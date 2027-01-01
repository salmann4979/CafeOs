import smtplib
from email.message import EmailMessage
from datetime import date, datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import segno
from fpdf import FPDF
from fastapi.responses import FileResponse
from io import BytesIO
import base64, hashlib, hmac, os, secrets, re

from dotenv import load_dotenv

from fastapi import Response, FastAPI, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, String, Integer, DateTime, ForeignKey, Float, Boolean, Text, UniqueConstraint, select, func
from sqlalchemy.orm import object_session, DeclarativeBase, Mapped, mapped_column, sessionmaker, Session, relationship

BASE = Path(__file__).resolve().parent
load_dotenv(BASE / ".env")
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is missing. Copy .env.example to .env and paste your Neon connection string.")
# Neon gives postgresql://...; SQLAlchemy needs the psycopg 3 driver named.
DATABASE_URL = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", DATABASE_URL)
# pre_ping reconnects after Neon suspends an idle database.
engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=300)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

class Base(DeclarativeBase): pass

class Cafe(Base):
    __tablename__ = "cafes"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True)
    owner_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    sessions: Mapped[list["LoginSession"]] = relationship(back_populates="cafe", cascade="all, delete-orphan")

class LoginSession(Base):
    __tablename__ = "login_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    cafe: Mapped[Cafe] = relationship(back_populates="sessions")

class MenuItem(Base):
    __tablename__ = "menu_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[str] = mapped_column(String(80), default="General")
    price: Mapped[float] = mapped_column(Float, nullable=False)
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    portion: Mapped["MenuPortion | None"] = relationship(cascade="all, delete-orphan")

# Separate table, so the existing menu_items table in Neon does not need changing.
class MenuPortion(Base):
    __tablename__ = "menu_portions"
    id: Mapped[int] = mapped_column(primary_key=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id", ondelete="CASCADE"), unique=True)
    half_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    quarter_price: Mapped[float | None] = mapped_column(Float, nullable=True)

class CafeTable(Base):
    __tablename__ = "cafe_tables"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    label: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    table_id: Mapped[int | None] = mapped_column(ForeignKey("cafe_tables.id"), nullable=True)
    order_number: Mapped[str] = mapped_column(String(24), index=True)
    customer_name: Mapped[str] = mapped_column(String(100), default="Guest")
    status: Mapped[str] = mapped_column(String(24), default="New")
    total: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")

class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    menu_item_id: Mapped[int] = mapped_column(Integer)
    item_name: Mapped[str] = mapped_column(String(140))
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[float] = mapped_column(Float)
    order: Mapped[Order] = relationship(back_populates="items")


class InventoryItem(Base):
    __tablename__ = "inventory_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    unit: Mapped[str] = mapped_column(String(30), default="pcs")
    quantity: Mapped[float] = mapped_column(Float, default=0)
    low_stock_at: Mapped[float] = mapped_column(Float, default=5)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)

class StaffMember(Base):
    __tablename__ = "staff_members"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(80), default="Staff")
    phone: Mapped[str] = mapped_column(String(30), default="")
    salary: Mapped[float] = mapped_column(Float, default=0)

class Expense(Base):
    __tablename__ = "expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="Other")
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Bill(Base):
    __tablename__ = "bills"
    __table_args__ = (UniqueConstraint("cafe_id", "bill_no"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), unique=True)
    bill_no: Mapped[int] = mapped_column(Integer)
    subtotal: Mapped[float] = mapped_column(Float)
    discount: Mapped[float] = mapped_column(Float, default=0)
    gst_rate: Mapped[float] = mapped_column(Float, default=5)
    cgst: Mapped[float] = mapped_column(Float)
    sgst: Mapped[float] = mapped_column(Float)
    total: Mapped[float] = mapped_column(Float)
    method: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    order: Mapped[Order] = relationship()
    extra: Mapped[list["BillOrder"]] = relationship()

class StaffLogin(Base):
    __tablename__ = "staff_logins"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256))
    role: Mapped[str] = mapped_column(String(10))

class SessionStaff(Base):
    __tablename__ = "session_staff"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    staff_login_id: Mapped[int] = mapped_column(ForeignKey("staff_logins.id"), index=True)

class Attempt(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

# Counted in the database because Vercel does not keep memory between requests.
def client_ip(request: Request) -> str:
    return request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?")

def limit_key(*parts) -> str:
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()

def check_limit(db: Session, key: str, limit: int, minutes: int, message: str):
    since = datetime.utcnow() - timedelta(minutes=minutes)
    if db.scalar(select(func.count()).select_from(Attempt).where(Attempt.key == key, Attempt.created_at > since)) >= limit:
        raise HTTPException(429, message)

class BillOrder(Base):
    """Further orders of the same table that are covered by one bill."""
    __tablename__ = "bill_orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    bill_id: Mapped[int] = mapped_column(ForeignKey("bills.id"), index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), unique=True)
    order: Mapped[Order] = relationship()

class CafeDetails(Base):
    __tablename__ = "cafe_details"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), unique=True)
    address: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(20), default="")
    gstin: Mapped[str] = mapped_column(String(15), default="")

class ItemCost(Base):
    __tablename__ = "item_costs"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    menu_item_id: Mapped[int] = mapped_column(Integer, unique=True)
    cost: Mapped[float] = mapped_column(Float)

class Leftover(Base):
    __tablename__ = "leftovers"
    __table_args__ = (UniqueConstraint("menu_item_id", "day"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    menu_item_id: Mapped[int] = mapped_column(Integer)
    day: Mapped[str] = mapped_column(String(10))
    quantity: Mapped[float] = mapped_column(Float)

class ItemPhoto(Base):
    __tablename__ = "item_photos"
    id: Mapped[int] = mapped_column(primary_key=True)
    menu_item_id: Mapped[int] = mapped_column(Integer, unique=True)
    data: Mapped[str] = mapped_column(Text)

class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), index=True)
    order_number: Mapped[str] = mapped_column(String(40), unique=True)
    stars: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Subscription(Base):
    __tablename__ = "subscriptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(ForeignKey("cafes.id"), unique=True)
    paid_until: Mapped[str] = mapped_column(String(10))

class Activity(Base):
    __tablename__ = "activity"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, index=True)
    who: Mapped[str] = mapped_column(String(140))
    action: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class CafeUpi(Base):
    __tablename__ = "cafe_upi"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, unique=True)
    upi_id: Mapped[str] = mapped_column(String(80))

class OrderPhone(Base):
    __tablename__ = "order_phones"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(Integer, unique=True)
    phone: Mapped[str] = mapped_column(String(10))

def clean_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value or "")[-10:]
    return digits if len(digits) == 10 else ""

class CafeGst(Base):
    __tablename__ = "cafe_gst"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, unique=True)
    rate: Mapped[float] = mapped_column(Float, default=0)

def gst_rate_of(db: Session, cafe_id: int) -> float:
    return db.scalar(select(CafeGst.rate).where(CafeGst.cafe_id == cafe_id)) or 0

class BillLink(Base):
    __tablename__ = "bill_links"
    id: Mapped[int] = mapped_column(primary_key=True)
    bill_id: Mapped[int] = mapped_column(Integer, unique=True)
    token: Mapped[str] = mapped_column(String(40), unique=True)

def bill_pdf_path(db: Session, bill_id: int) -> str:
    x = db.scalar(select(BillLink).where(BillLink.bill_id == bill_id))
    if not x:
        x = BillLink(bill_id=bill_id, token=secrets.token_urlsafe(18)); db.add(x); db.commit()
    return f"/bill/{x.token}.pdf"

Base.metadata.create_all(engine)
app = FastAPI(title="CafeOS API", version="1.0.0", description="CafeOS café management", docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")
bearer = HTTPBearer(auto_error=False)

class RegisterInput(BaseModel):
    cafe_name: str
    owner_name: str
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)
class LoginInput(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)
class MenuInput(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    description: str = ""
    category: str = "General"
    price: float = Field(gt=0)
    available: bool = True
    half_price: float | None = Field(default=None, gt=0)
    quarter_price: float | None = Field(default=None, gt=0)
class TableInput(BaseModel):
    label: str = Field(min_length=1, max_length=40)
class OrderLine(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1, le=30)
    portion: str = "Full"
class PublicOrderInput(BaseModel):
    table_id: int | None = None
    customer_name: str = "Guest"
    phone: str = Field(default="", max_length=20)
    items: list[OrderLine] = Field(min_length=1, max_length=50)
class StatusInput(BaseModel):
    status: str

class InventoryInput(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    unit: str = "pcs"
    quantity: float = Field(ge=0)
    low_stock_at: float = Field(ge=0)
    unit_cost: float = Field(ge=0)
class StaffInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    role: str = "Staff"
    phone: str = ""
    salary: float = Field(ge=0)
class ExpenseInput(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: str = "Other"
    amount: float = Field(gt=0)


def db_session():
    db = SessionLocal()
    try: yield db
    finally: db.close()
def hash_password(password: str, salt: bytes | None = None, rounds: int = 600_000) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, rounds)
    return f"{rounds}${salt.hex()}${digest.hex()}"
def verify_password(password: str, stored: str) -> bool:
    try:
        parts = stored.split("$")
        rounds = int(parts[0]) if len(parts) == 3 else 240_000  # old accounts keep working
        fresh = hash_password(password, bytes.fromhex(parts[-2]), rounds).split("$")[-1]
        return hmac.compare_digest(fresh, parts[-1])
    except (ValueError, IndexError):
        return False
def slugify(value: str) -> str:
    slug = "-".join("".join(c.lower() if c.isalnum() else " " for c in value).split())[:120]
    return slug or "my-cafe"
# What staff may call. Anything not listed here is owner-only.
ROLE_ACCESS = {
    "cashier": [("GET", r"/api/auth/me"), ("GET", r"/api/menu"), ("GET|POST", r"/api/bills(/.*)?"), ("GET|PATCH", r"/api/soldout(/\d+)?"), ("GET", r"/api/cafe-details"), ("GET", r"/api/reports/daily"),
                ("GET", r"/api/orders"), ("PATCH", r"/api/orders/\d+/status")],
    "kitchen": [("GET", r"/api/auth/me"), ("GET", r"/api/kitchen/summary"), ("GET|PATCH", r"/api/soldout(/\d+)?"), ("PATCH", r"/api/orders/\d+/status")],
}
def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
def current_cafe(request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(db_session)) -> Cafe:
    if not credentials: raise HTTPException(status_code=401, detail="Please sign in")
    role = "owner"
    session = db.scalar(select(LoginSession).where(LoginSession.token_hash == token_digest(credentials.credentials)))
    if not session:
        # staff sessions are stored under a different hash, so they can never count as the owner
        digest = token_digest("staff:" + credentials.credentials)
        session = db.scalar(select(LoginSession).where(LoginSession.token_hash == digest))
        link = db.scalar(select(SessionStaff).where(SessionStaff.token_hash == digest))
        staff = db.get(StaffLogin, link.staff_login_id) if link else None
        if not session or not staff: raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
        role = staff.role
    if session.expires_at < datetime.utcnow(): raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    if role != "owner" and not any(re.fullmatch(methods, request.method) and re.fullmatch(path, request.url.path) for methods, path in ROLE_ACCESS.get(role, [])):
        raise HTTPException(status_code=403, detail="Your login does not have access to this")
    cafe = db.get(Cafe, session.cafe_id)
    if not cafe: raise HTTPException(status_code=401, detail="Account not found")
    cafe.role = role
    request.state.cafe_id = cafe.id
    request.state.who = "Owner" if role == "owner" else f"{staff.name} ({role})"
    open_paths = ("/api/auth/me", "/api/account", "/api/account/password", "/api/account/backup")
    until = paid_until(db, cafe.id)
    if request.url.path not in open_paths and until == PENDING:
        raise HTTPException(403, "Your café is waiting for approval. Please contact Vikastra Technologies.")
    if request.url.path not in open_paths and until < today_ist().isoformat():
        raise HTTPException(402, "Your CafeOS subscription has ended. Please contact Vikastra Technologies.")
    return cafe

PENDING = "2000-01-01"  # new cafes wait for admin approval

def paid_until(db: Session, cafe_id: int) -> str:
    x = db.scalar(select(Subscription).where(Subscription.cafe_id == cafe_id))
    if not x:  # every cafe starts with 30 free days
        x = Subscription(cafe_id=cafe_id, paid_until=(today_ist() + timedelta(days=30)).isoformat())
        db.add(x); db.commit()
    return x.paid_until
def issue_session(db: Session, cafe: Cafe) -> str:
    token = secrets.token_urlsafe(36)
    db.add(LoginSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), cafe_id=cafe.id, expires_at=datetime.utcnow()+timedelta(days=7)))
    db.commit(); return token
def cafe_payload(cafe):
    return {"id":cafe.id,"name":cafe.name,"slug":cafe.slug,"owner_name":cafe.owner_name,"email":cafe.email,"role":getattr(cafe,"role","owner")}
def item_payload(x):
    return {"id":x.id,"name":x.name,"description":x.description,"category":x.category,"price":x.price,"available":x.available,"half_price":x.portion.half_price if x.portion else None,"quarter_price":x.portion.quarter_price if x.portion else None}
def set_portions(x, data):
    if not x.portion: x.portion = MenuPortion()
    x.portion.half_price, x.portion.quarter_price = data.half_price, data.quarter_price
def portion_of(item, portion):
    """Price and printed name for a portion; the price always comes from the database."""
    p = item.portion
    price = {"Full": item.price, "Half": p.half_price if p else None, "Quarter": p.quarter_price if p else None}.get(portion)
    if price is None: raise HTTPException(400, f"{item.name} is not available as {portion}")
    return price, item.name if portion == "Full" else f"{item.name[:128]} ({portion})"
def order_payload(o):
    db = object_session(o)
    return {"phone": (db.scalar(select(OrderPhone.phone).where(OrderPhone.order_id == o.id)) if db else "") or "","id":o.id,"order_number":o.order_number,"table":o.table_id,"customer_name":o.customer_name,"status":o.status,"total":round(o.total,2),"created_at":o.created_at.isoformat(),"items":[{"name":i.item_name,"quantity":i.quantity,"unit_price":i.unit_price} for i in o.items]}

@app.get("/", response_class=HTMLResponse)
def home(): return (BASE / "static" / "index.html").read_text()
@app.post("/api/auth/register")
def register(data: RegisterInput, request: Request, db: Session = Depends(db_session)):
    signup_key = limit_key("signup", client_ip(request))
    check_limit(db, signup_key, 5, 60, "Too many sign-ups from this network. Try again later.")
    db.add(Attempt(key=signup_key)); db.commit()
    cafe_name, owner, email = data.cafe_name.strip(), data.owner_name.strip(), data.email.lower().strip()
    if len(cafe_name)<2 or len(owner)<2: raise HTTPException(422,"Please enter valid names")
    if "@" not in email or "." not in email.split("@")[-1]: raise HTTPException(422,"Please enter a valid email address")
    if len(data.password)<8: raise HTTPException(422,"Password must be at least 8 characters")
    if db.scalar(select(Cafe).where(Cafe.email==email)): raise HTTPException(409,"An account with this email already exists")
    base=slugify(cafe_name); slug=base; n=1
    while db.scalar(select(Cafe).where(Cafe.slug==slug)): n+=1; slug=f"{base}-{n}"
    cafe=Cafe(name=cafe_name,slug=slug,owner_name=owner,email=email,password_hash=hash_password(data.password))
    db.add(cafe); db.commit(); db.refresh(cafe)
    db.add(Subscription(cafe_id=cafe.id, paid_until=PENDING)); db.commit()
    return {"access_token":issue_session(db,cafe),"token_type":"bearer","cafe":cafe_payload(cafe)}
@app.post("/api/auth/login")
def login(data: LoginInput, request: Request, db: Session=Depends(db_session)):
    who=data.email.lower().strip()
    ip=client_ip(request); user_key=limit_key("login",ip,who); ip_key=limit_key("login-ip",ip)
    wait="Too many wrong attempts. Try again after 15 minutes."
    check_limit(db,user_key,5,15,wait); check_limit(db,ip_key,30,15,wait)
    def failed(message):
        db.add_all([Attempt(key=user_key),Attempt(key=ip_key)]); db.commit()
        raise HTTPException(401,message)
    if "@" not in who:
        staff=db.scalar(select(StaffLogin).where(StaffLogin.username==who))
        if not staff or not verify_password(data.password,staff.password_hash): failed("Incorrect username or password")
        token=secrets.token_urlsafe(36); digest=token_digest("staff:"+token)
        db.add(LoginSession(token_hash=digest, cafe_id=staff.cafe_id, expires_at=datetime.utcnow()+timedelta(days=1)))
        db.add(SessionStaff(token_hash=digest, staff_login_id=staff.id)); db.commit()
        cafe=db.get(Cafe,staff.cafe_id); cafe.role=staff.role
        return {"access_token":token,"token_type":"bearer","cafe":cafe_payload(cafe)}
    cafe=db.scalar(select(Cafe).where(Cafe.email==who))
    if not cafe or not verify_password(data.password,cafe.password_hash): failed("Incorrect email or password")
    return {"access_token":issue_session(db,cafe),"token_type":"bearer","cafe":cafe_payload(cafe)}
@app.get("/api/auth/me")
def me(cafe:Cafe=Depends(current_cafe)):
    return {**cafe_payload(cafe),"created_at":cafe.created_at.isoformat()}
@app.post("/api/auth/logout")
def logout(credentials:HTTPAuthorizationCredentials|None=Depends(bearer),db:Session=Depends(db_session)):
    if credentials:
        for h in (token_digest(credentials.credentials), token_digest("staff:"+credentials.credentials)):
            for row in [*db.scalars(select(LoginSession).where(LoginSession.token_hash==h)), *db.scalars(select(SessionStaff).where(SessionStaff.token_hash==h))]: db.delete(row)
        db.commit()
    return {"message":"Signed out"}
@app.get("/api/health")
def health(): return {"status":"ok","product":"CafeOS"}
@app.get("/api/menu")
def list_menu(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    return [item_payload(x) for x in db.scalars(select(MenuItem).where(MenuItem.cafe_id==cafe.id).order_by(MenuItem.category,MenuItem.name)).all()]
@app.post("/api/menu")
def create_menu(data:MenuInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=MenuItem(cafe_id=cafe.id,name=data.name.strip(),description=data.description.strip(),category=data.category.strip() or "General",price=data.price,available=data.available)
    set_portions(x,data); db.add(x); db.commit(); db.refresh(x); return item_payload(x)
@app.put("/api/menu/{item_id}")
def update_menu(item_id:int,data:MenuInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(MenuItem).where(MenuItem.id==item_id,MenuItem.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Menu item not found")
    for k,v in data.model_dump(exclude={"half_price","quarter_price"}).items(): setattr(x,k,v)
    set_portions(x,data)
    db.commit(); db.refresh(x); return item_payload(x)
@app.delete("/api/menu/{item_id}")
def delete_menu(item_id:int,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(MenuItem).where(MenuItem.id==item_id,MenuItem.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Menu item not found")
    db.delete(x); db.commit(); return {"message":"Menu item deleted"}

# Tables and QR menu links.
@app.get("/api/tables")
def list_tables(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    return [{"id":t.id,"label":t.label,"menu_url":f"/c/{cafe.slug}?table={t.id}"} for t in db.scalars(select(CafeTable).where(CafeTable.cafe_id==cafe.id).order_by(CafeTable.id)).all()]
@app.post("/api/tables")
def create_table(data:TableInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    if db.scalar(select(CafeTable).where(CafeTable.cafe_id==cafe.id,CafeTable.label==data.label.strip())): raise HTTPException(409,"This table already exists")
    t=CafeTable(cafe_id=cafe.id,label=data.label.strip()); db.add(t); db.commit(); db.refresh(t)
    return {"id":t.id,"label":t.label,"menu_url":f"/c/{cafe.slug}?table={t.id}"}
@app.delete("/api/tables/{table_id}")
def delete_table(table_id:int,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    t=db.scalar(select(CafeTable).where(CafeTable.id==table_id,CafeTable.cafe_id==cafe.id))
    if not t: raise HTTPException(404,"Table not found")
    if db.scalar(select(Order).where(Order.table_id==t.id)): raise HTTPException(409,"This table has order history and cannot be deleted")
    db.delete(t); db.commit(); return {"message":"Table deleted"}

# Customer-facing menu and ordering. No account is required to browse or place an order.
@app.get("/c/{slug}",response_class=HTMLResponse)
def public_menu(slug:str):
    if not re.fullmatch(r"[\w-]+", slug): raise HTTPException(404, "Cafe not found")
    page=(BASE/"static"/"customer.html").read_text()
    return page.replace("__CAFE_SLUG__",slug)
@app.get("/api/public/{slug}/menu")
def public_menu_data(slug:str,db:Session=Depends(db_session)):
    cafe=db.scalar(select(Cafe).where(Cafe.slug==slug))
    if not cafe: raise HTTPException(404,"Café not found")
    items=db.scalars(select(MenuItem).where(MenuItem.cafe_id==cafe.id,MenuItem.available==True).order_by(MenuItem.category,MenuItem.name)).all()
    tables=db.scalars(select(CafeTable).where(CafeTable.cafe_id==cafe.id)).all()
    return {"cafe":cafe.name,"items":[item_payload(x) for x in items],"tables":[{"id":t.id,"label":t.label} for t in tables]}
@app.post("/api/public/{slug}/orders")
def place_order(slug:str,data:PublicOrderInput,request:Request,db:Session=Depends(db_session)):
    # stop one device flooding the kitchen; the whole cafe Wi-Fi shares one IP, so keep it generous
    order_key = limit_key("public-order", client_ip(request), slug)
    check_limit(db, order_key, 30, 10, "Too many orders at once. Please order at the counter.")
    db.add(Attempt(key=order_key)); db.commit()
    shop = db.scalar(select(Cafe).where(Cafe.slug == slug))
    if shop and paid_until(db, shop.id) < today_ist().isoformat(): raise HTTPException(402, "Online ordering is not available now. Please order at the counter.")
    if not data.table_id and not data.customer_name.startswith("Takeaway"): data.customer_name=f"Takeaway: {data.customer_name}"[:100]
    cafe=db.scalar(select(Cafe).where(Cafe.slug==slug))
    if not cafe: raise HTTPException(404,"Café not found")
    if data.table_id and not db.scalar(select(CafeTable).where(CafeTable.id==data.table_id,CafeTable.cafe_id==cafe.id)): raise HTTPException(400,"Invalid table")
    ids=[(line.menu_item_id,line.portion) for line in data.items]
    if len(ids)!=len(set(ids)): raise HTTPException(400,"Please combine duplicate menu items")
    items=[]; total=0.0
    for line in data.items:
        item=db.scalar(select(MenuItem).where(MenuItem.id==line.menu_item_id,MenuItem.cafe_id==cafe.id,MenuItem.available==True))
        if not item: raise HTTPException(400,"One or more menu items are unavailable")
        price,label=portion_of(item,line.portion); items.append((item,label,price,line.quantity)); total+=price*line.quantity
    order=Order(cafe_id=cafe.id,table_id=data.table_id,order_number="C"+secrets.token_hex(8).upper(),customer_name=data.customer_name.strip()[:100] or "Guest",status="Pending",total=round(total,2))
    db.add(order); db.flush()
    for item,label,price,qty in items: db.add(OrderItem(order_id=order.id,menu_item_id=item.id,item_name=label,quantity=qty,unit_price=price))
    if clean_phone(data.phone): db.add(OrderPhone(order_id=order.id, phone=clean_phone(data.phone)))
    db.commit(); db.refresh(order)
    return {"message":"Order placed","order":order_payload(order)}

# Kitchen display and order status controls.
@app.get("/api/orders")
def list_orders(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    orders=db.scalars(select(Order).where(Order.cafe_id==cafe.id).order_by(Order.created_at.desc()).limit(100)).all()
    return [order_payload(o) for o in orders]
@app.patch("/api/orders/{order_id}/status")
def update_order_status(request: Request, order_id:int,data:StatusInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    allowed={"New","Preparing","Ready","Served","Cancelled"}
    if data.status not in allowed: raise HTTPException(422,"Invalid order status")
    request.state.note = "to " + data.status
    order=db.scalar(select(Order).where(Order.id==order_id,Order.cafe_id==cafe.id))
    if not order: raise HTTPException(404,"Order not found")
    order.status=data.status; db.commit(); db.refresh(order); return order_payload(order)
@app.get("/api/kitchen/summary")
def kitchen_summary(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    active=db.scalars(select(Order).where(Order.cafe_id==cafe.id,Order.status.in_(["New","Preparing","Ready"])).order_by(Order.created_at)).all()
    return [order_payload(o) for o in active]


# Inventory, staff, expenses and analytics. Every query is café-scoped.
@app.get("/api/inventory")
def inventory_list(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    rows=db.scalars(select(InventoryItem).where(InventoryItem.cafe_id==cafe.id).order_by(InventoryItem.name)).all()
    return [{"id":x.id,"name":x.name,"unit":x.unit,"quantity":x.quantity,"low_stock_at":x.low_stock_at,"unit_cost":x.unit_cost,"low_stock":x.quantity<=x.low_stock_at} for x in rows]
@app.post("/api/inventory")
def inventory_create(data:InventoryInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=InventoryItem(cafe_id=cafe.id,**data.model_dump()); db.add(x); db.commit(); db.refresh(x); return {"id":x.id,"name":x.name}
@app.put("/api/inventory/{item_id}")
def inventory_update(item_id:int,data:InventoryInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(InventoryItem).where(InventoryItem.id==item_id,InventoryItem.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Inventory item not found")
    for k,v in data.model_dump().items(): setattr(x,k,v)
    db.commit(); return {"message":"Inventory updated"}
@app.delete("/api/inventory/{item_id}")
def inventory_delete(item_id:int,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(InventoryItem).where(InventoryItem.id==item_id,InventoryItem.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Inventory item not found")
    db.delete(x); db.commit(); return {"message":"Deleted"}
@app.get("/api/staff")
def staff_list(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    rows=db.scalars(select(StaffMember).where(StaffMember.cafe_id==cafe.id).order_by(StaffMember.name)).all()
    return [{"id":x.id,"name":x.name,"role":x.role,"phone":x.phone,"salary":x.salary} for x in rows]
@app.post("/api/staff")
def staff_create(data:StaffInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=StaffMember(cafe_id=cafe.id,**data.model_dump()); db.add(x); db.commit(); return {"message":"Staff member added"}
@app.delete("/api/staff/{staff_id}")
def staff_delete(staff_id:int,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(StaffMember).where(StaffMember.id==staff_id,StaffMember.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Staff member not found")
    db.delete(x); db.commit(); return {"message":"Deleted"}
@app.get("/api/expenses")
def expense_list(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    rows=db.scalars(select(Expense).where(Expense.cafe_id==cafe.id).order_by(Expense.created_at.desc()).limit(200)).all()
    return [{"id":x.id,"title":x.title,"category":x.category,"amount":x.amount,"created_at":x.created_at.isoformat()} for x in rows]
@app.post("/api/expenses")
def expense_create(data:ExpenseInput,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=Expense(cafe_id=cafe.id,**data.model_dump()); db.add(x); db.commit(); return {"message":"Expense recorded"}
@app.delete("/api/expenses/{expense_id}")
def expense_delete(expense_id:int,cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    x=db.scalar(select(Expense).where(Expense.id==expense_id,Expense.cafe_id==cafe.id))
    if not x: raise HTTPException(404,"Expense not found")
    db.delete(x); db.commit(); return {"message":"Deleted"}
@app.get("/api/analytics")
def analytics(cafe:Cafe=Depends(current_cafe),db:Session=Depends(db_session)):
    start=datetime.utcnow().replace(hour=0,minute=0,second=0,microsecond=0)
    month=start.replace(day=1)
    today_orders=db.scalars(select(Order).where(Order.cafe_id==cafe.id,Order.created_at>=start,Order.status.not_in(["Cancelled","Pending"]))).all()
    month_orders=db.scalars(select(Order).where(Order.cafe_id==cafe.id,Order.created_at>=month,Order.status.not_in(["Cancelled","Pending"]))).all()
    today_exp=sum(x.amount for x in db.scalars(select(Expense).where(Expense.cafe_id==cafe.id,Expense.created_at>=start)).all())
    month_exp=sum(x.amount for x in db.scalars(select(Expense).where(Expense.cafe_id==cafe.id,Expense.created_at>=month)).all())
    return {"today_sales":round(sum(x.total for x in today_orders),2),"today_expenses":round(today_exp,2),"today_estimated_profit":round(sum(x.total for x in today_orders)-today_exp,2),"month_sales":round(sum(x.total for x in month_orders),2),"month_expenses":round(month_exp,2),"month_estimated_profit":round(sum(x.total for x in month_orders)-month_exp,2),"today_orders":len(today_orders),"month_orders":len(month_orders)}


# POS billing. Prices and tax are always calculated here, never trusted from the browser.
class BillInput(BaseModel):
    phone: str = Field(default="", max_length=20)
    items: list[OrderLine] = Field(min_length=1)
    customer_name: str = "Guest"
    discount: float = Field(default=0, ge=0)
    gst_rate: float = 5
    method: str = "Cash"

def paise(value):
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def bill_payload(b):
    ids = [b.order_id, *[x.order_id for x in b.extra]]
    phone = object_session(b).scalar(select(OrderPhone.phone).where(OrderPhone.order_id.in_(ids)).limit(1))
    return {"pdf": bill_pdf_path(object_session(b), b.id), "phone": phone or "","id": b.id, "bill_no": b.bill_no, "created_at": b.created_at.isoformat() + "Z",
            "customer_name": b.order.customer_name, "status": b.order.status,
            "subtotal": b.subtotal, "discount": b.discount, "gst_rate": b.gst_rate,
            "cgst": b.cgst, "sgst": b.sgst, "total": b.total, "method": b.method,
            "items": [{"name": i.item_name, "quantity": i.quantity, "unit_price": i.unit_price} for o in [b.order, *[x.order for x in b.extra]] for i in o.items]}

@app.post("/api/bills")
def create_bill(data: BillInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    if data.method not in {"Cash", "UPI"}: raise HTTPException(422, "Choose Cash or UPI")
    if data.gst_rate not in {0, 5, 18}: raise HTTPException(422, "Invalid GST rate")
    ids = [(line.menu_item_id, line.portion) for line in data.items]
    if len(ids) != len(set(ids)): raise HTTPException(400, "Please combine duplicate menu items")
    # lock this cafe's row so two counters cannot get the same bill number
    db.execute(select(Cafe.id).where(Cafe.id == cafe.id).with_for_update())
    lines, subtotal = [], Decimal("0")
    for line in data.items:
        item = db.scalar(select(MenuItem).where(MenuItem.id == line.menu_item_id, MenuItem.cafe_id == cafe.id, MenuItem.available == True))
        if not item: raise HTTPException(400, "One or more menu items are unavailable")
        price, label = portion_of(item, line.portion)
        lines.append((item, label, price, line.quantity)); subtotal += paise(price) * line.quantity
    discount = paise(data.discount)
    if discount > subtotal: raise HTTPException(422, "Discount is more than the subtotal")
    taxable = subtotal - discount
    half = paise(taxable * Decimal(str(data.gst_rate)) / 200)
    total = taxable + half * 2
    order = Order(cafe_id=cafe.id, order_number="P" + secrets.token_hex(8).upper(),
                  customer_name=data.customer_name.strip()[:100] or "Guest", status="New", total=float(total))
    order.items = [OrderItem(menu_item_id=i.id, item_name=label, quantity=q, unit_price=price) for i, label, price, q in lines]
    bill_no = (db.scalar(select(func.max(Bill.bill_no)).where(Bill.cafe_id == cafe.id)) or 0) + 1
    bill = Bill(cafe_id=cafe.id, order=order, bill_no=bill_no, subtotal=float(subtotal), discount=float(discount),
                gst_rate=data.gst_rate, cgst=float(half), sgst=float(half), total=float(total), method=data.method)
    db.add(bill); db.flush()
    if clean_phone(data.phone): db.add(OrderPhone(order_id=order.id, phone=clean_phone(data.phone)))
    db.commit(); db.refresh(bill)
    return bill_payload(bill)

@app.get("/api/bills")
def list_bills(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    rows = db.scalars(select(Bill).where(Bill.cafe_id == cafe.id).order_by(Bill.bill_no.desc()).limit(20)).all()
    return [bill_payload(b) for b in rows]


# Staff logins, managed by the owner (current_cafe blocks everyone else).
class StaffLoginInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    username: str
    password: str = Field(min_length=8)
    role: str

@app.get("/api/logins")
def list_logins(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    rows = db.scalars(select(StaffLogin).where(StaffLogin.cafe_id == cafe.id).order_by(StaffLogin.name)).all()
    return [{"id": x.id, "name": x.name, "username": x.username, "role": x.role} for x in rows]

@app.post("/api/logins")
def create_staff_login(data: StaffLoginInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    username = data.username.lower().strip()
    if not re.fullmatch(r"[a-z0-9._-]{3,30}", username): raise HTTPException(422, "Username: 3-30 letters, numbers, dot, dash or underscore")
    if data.role not in ROLE_ACCESS: raise HTTPException(422, "Role must be cashier, kitchen or delivery")
    if db.scalar(select(StaffLogin).where(StaffLogin.username == username)): raise HTTPException(409, "This username is already taken")
    db.add(StaffLogin(cafe_id=cafe.id, name=data.name.strip(), username=username, password_hash=hash_password(data.password), role=data.role))
    db.commit(); return {"message": "Login created"}

@app.delete("/api/logins/{login_id}")
def delete_staff_login(login_id: int, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    x = db.scalar(select(StaffLogin).where(StaffLogin.id == login_id, StaffLogin.cafe_id == cafe.id))
    if not x: raise HTTPException(404, "Login not found")
    for link in db.scalars(select(SessionStaff).where(SessionStaff.staff_login_id == x.id)).all():
        for s in db.scalars(select(LoginSession).where(LoginSession.token_hash == link.token_hash)).all(): db.delete(s)
        db.delete(link)
    db.flush(); db.delete(x); db.commit(); return {"message": "Login removed"}


# Billing for QR table orders: all unbilled orders of one table go on one bill.
class TableBillInput(BaseModel):
    order_ids: list[int] = Field(min_length=1)
    discount: float = Field(default=0, ge=0)
    gst_rate: float = 5
    method: str = "Cash"

def unbilled_orders(db: Session, cafe_id: int):
    billed = set(db.scalars(select(Bill.order_id).where(Bill.cafe_id == cafe_id)))
    billed |= set(db.scalars(select(BillOrder.order_id).join(Bill, Bill.id == BillOrder.bill_id).where(Bill.cafe_id == cafe_id)))
    rows = db.scalars(select(Order).where(Order.cafe_id == cafe_id, (Order.table_id.is_not(None)) | Order.customer_name.startswith("Takeaway") | Order.customer_name.startswith("Delivery:"), Order.status.not_in(["Cancelled","Pending"]),
                                          Order.created_at > datetime.utcnow() - timedelta(hours=24)).order_by(Order.id)).all()
    return [o for o in rows if o.id not in billed]

@app.get("/api/bills/tables")
def open_tables(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    groups = {}
    for o in unbilled_orders(db, cafe.id):
        t = db.get(CafeTable, o.table_id) if o.table_id else None
        g = groups.setdefault(o.table_id or f"t{o.id}", {"label": t.label if t else o.customer_name, "order_ids": [], "items": [], "subtotal": 0})
        g["order_ids"].append(o.id)
        g.setdefault("lines", []).extend({"name": i.item_name, "quantity": i.quantity, "unit_price": i.unit_price} for i in o.items)
        g["items"] += [f"{i.item_name} × {i.quantity}" for i in o.items]
        g["subtotal"] = round(g["subtotal"] + o.total, 2)
        g["served"] = g.get("served", True) and o.status == "Served"
    return list(groups.values())

@app.post("/api/bills/tables")
def bill_table(data: TableBillInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    if data.method not in {"Cash", "UPI"}: raise HTTPException(422, "Choose Cash or UPI")
    if data.gst_rate not in {0, 5, 18}: raise HTTPException(422, "Invalid GST rate")
    db.execute(select(Cafe.id).where(Cafe.id == cafe.id).with_for_update())
    orders = [o for o in unbilled_orders(db, cafe.id) if o.id in set(data.order_ids)]
    if len(orders) != len(set(data.order_ids)) or len({o.table_id or -o.id for o in orders}) != 1:
        raise HTTPException(409, "These orders have changed. Refresh and try again.")
    parts = [sum(paise(i.unit_price) * i.quantity for i in o.items) for o in orders]
    subtotal, discount = sum(parts), paise(data.discount)
    if discount > subtotal: raise HTTPException(422, "Discount is more than the subtotal")
    half = paise((subtotal - discount) * Decimal(str(data.gst_rate)) / 200)
    total = subtotal - discount + half * 2
    # share the billed amount across the orders so Analytics matches the money received
    left = total
    for n, o in enumerate(orders):
        share = left if n == len(orders) - 1 else paise(total * parts[n] / subtotal)
        o.total = float(share); left -= share
    bill_no = (db.scalar(select(func.max(Bill.bill_no)).where(Bill.cafe_id == cafe.id)) or 0) + 1
    bill = Bill(cafe_id=cafe.id, order=orders[0], bill_no=bill_no, subtotal=float(subtotal), discount=float(discount),
                gst_rate=data.gst_rate, cgst=float(half), sgst=float(half), total=float(total), method=data.method)
    bill.extra = [BillOrder(order=o) for o in orders[1:]]
    db.add(bill); db.commit(); db.refresh(bill)
    return bill_payload(bill)


# Café details printed on bills, and the end-of-day closing report.
class CafeDetailsInput(BaseModel):
    address: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=20)
    gstin: str = ""
    upi: str = Field(default="", max_length=80)
    gst_rate: float | None = None

@app.get("/api/cafe-details")
def get_details(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    x = db.scalar(select(CafeDetails).where(CafeDetails.cafe_id == cafe.id))
    u = db.scalar(select(CafeUpi).where(CafeUpi.cafe_id == cafe.id))
    return {"gst_rate": gst_rate_of(db, cafe.id), "upi": u.upi_id if u else "", "address": x.address if x else "", "phone": x.phone if x else "", "gstin": x.gstin if x else ""}

@app.put("/api/cafe-details")
def save_details(data: CafeDetailsInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    gstin = data.gstin.strip().upper()
    if gstin and not re.fullmatch(r"[0-9A-Z]{15}", gstin): raise HTTPException(422, "GSTIN must be 15 letters and numbers")
    x = db.scalar(select(CafeDetails).where(CafeDetails.cafe_id == cafe.id)) or CafeDetails(cafe_id=cafe.id)
    upi = data.upi.strip()
    if upi and not re.fullmatch(r"[\w.\-]+@[\w.\-]+", upi): raise HTTPException(422, "Enter a valid UPI ID, like name@bank")
    u = db.scalar(select(CafeUpi).where(CafeUpi.cafe_id == cafe.id)) or CafeUpi(cafe_id=cafe.id)
    u.upi_id = upi; db.add(u)
    if data.gst_rate is not None:
        if data.gst_rate not in {0, 5, 18}: raise HTTPException(422, "GST rate must be 0, 5 or 18")
        g = db.scalar(select(CafeGst).where(CafeGst.cafe_id == cafe.id)) or CafeGst(cafe_id=cafe.id)
        g.rate = data.gst_rate; db.add(g)
    x.address, x.phone, x.gstin = data.address.strip(), data.phone.strip(), gstin
    db.add(x); db.commit()
    return {"message": "Saved"}

@app.get("/api/reports/daily")
def daily_report(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    ist = timedelta(hours=5, minutes=30)  # times are stored in UTC; the café's day is Indian time
    day = (datetime.utcnow() + ist).date()
    start = datetime.combine(day, datetime.min.time()) - ist
    bills = [b for b in db.scalars(select(Bill).where(Bill.cafe_id == cafe.id, Bill.created_at >= start))
             if b.order.status != "Cancelled"]
    add = lambda values: float(sum((paise(v) for v in values), Decimal("0")))
    return {"date": day.strftime("%d-%m-%Y"), "bills": len(bills), "total": add(b.total for b in bills),
            "cash": add(b.total for b in bills if b.method == "Cash"), "upi": add(b.total for b in bills if b.method == "UPI"),
            "gst": add(b.cgst + b.sgst for b in bills), "discount": add(b.discount for b in bills)}


# Tomorrow's demand, from real orders only. A plain average, not AI. Owner only.
@app.get("/api/predictions")
def predictions(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    ist = timedelta(hours=5, minutes=30)
    today = (datetime.utcnow() + ist).date()
    since = datetime.utcnow() - timedelta(days=57)
    days = {}
    for o in db.scalars(select(Order).where(Order.cafe_id == cafe.id, Order.status.not_in(["Cancelled","Pending"]), Order.created_at >= since)):
        day = (o.created_at + ist).date()
        if day >= today: continue  # today is not over yet
        sold = days.setdefault(day, {})
        for i in o.items: sold[i.item_name] = sold.get(i.item_name, 0) + i.quantity
    tomorrow = today + timedelta(days=1)
    out = {"date": tomorrow.strftime("%A, %d %b"), "days_of_data": len(days), "items": [], "basis": ""}
    if len(days) < 3: return out
    same = sorted((d for d in days if d.weekday() == tomorrow.weekday()), reverse=True)[:4]
    used = same if len(same) >= 2 else sorted(days, reverse=True)[:7]
    out["basis"] = f"last {len(used)} {tomorrow.strftime('%A')}s" if len(same) >= 2 else f"last {len(used)} days with sales"
    for name in sorted({n for d in used for n in days[d]}):
        counts = [days[d].get(name, 0) for d in used]
        out["items"].append({"name": name, "expected": int(sum(counts) / len(counts) + 0.5), "low": min(counts), "high": max(counts)})
    out["items"].sort(key=lambda x: -x["expected"])
    return out


# CafeOS Intelligence: simple averages over this cafe's own sales. Owner only.
NEEDED_DAYS = 21
PORTION_SIZE = {"(Half)": 0.5, "(Quarter)": 0.25}

class NumberInput(BaseModel):
    value: float = Field(ge=0, le=100000)

def own_item(db, cafe, item_id):
    if not db.scalar(select(MenuItem.id).where(MenuItem.id == item_id, MenuItem.cafe_id == cafe.id)):
        raise HTTPException(404, "Menu item not found")

@app.get("/qr.svg")
def qr_svg(text: str, request: Request):
    if not (text.startswith("upi://pay?") or re.match(r"https?://" + re.escape(request.url.netloc) + "/", text)):
        raise HTTPException(422, "Invalid QR text")
    if not 0 < len(text) <= 300: raise HTTPException(422, "Invalid QR text")
    out = BytesIO()
    segno.make(text, error="m").save(out, kind="svg", scale=8, border=3, light="white")
    return Response(out.getvalue(), media_type="image/svg+xml")

def today_ist():
    return (datetime.utcnow() + timedelta(hours=5, minutes=30)).date()

@app.put("/api/intel/cost/{item_id}")
def save_cost(item_id: int, data: NumberInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    own_item(db, cafe, item_id)
    x = db.scalar(select(ItemCost).where(ItemCost.menu_item_id == item_id)) or ItemCost(cafe_id=cafe.id, menu_item_id=item_id)
    x.cost = data.value; db.add(x); db.commit()
    return {"message": "Saved"}

@app.put("/api/intel/leftover/{item_id}")
def save_leftover(item_id: int, data: NumberInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    own_item(db, cafe, item_id)
    day = today_ist().isoformat()
    x = db.scalar(select(Leftover).where(Leftover.menu_item_id == item_id, Leftover.day == day)) or Leftover(cafe_id=cafe.id, menu_item_id=item_id, day=day)
    x.quantity = data.value; db.add(x); db.commit()
    return {"message": "Saved"}

@app.get("/api/intel")
def intelligence(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    ist, today = timedelta(hours=5, minutes=30), today_ist()
    orders = db.scalars(select(Order).where(Order.cafe_id == cafe.id, Order.status.not_in(["Cancelled","Pending"]),
                                            Order.created_at > datetime.utcnow() - timedelta(days=60))).all()
    sold, money, open_days = {}, {}, set()
    for o in orders:
        day = (o.created_at + ist).date()
        open_days.add(day)
        for i in o.items:
            plates = i.quantity * next((v for k, v in PORTION_SIZE.items() if i.item_name.endswith(k)), 1)
            key = (i.menu_item_id, day)
            sold[key] = sold.get(key, 0) + plates
            if day > today - timedelta(days=30):
                m = money.setdefault(i.menu_item_id, [0, 0])
                m[0] += plates; m[1] += i.unit_price * i.quantity
    past = sorted((d for d in open_days if d < today), reverse=True)
    tomorrow = today + timedelta(days=1)
    use = [d for d in past if d.weekday() == tomorrow.weekday()][:4]
    if len(use) < 2: use = past[:14]
    ready = len(past) >= NEEDED_DAYS
    costs = {c.menu_item_id: c.cost for c in db.scalars(select(ItemCost).where(ItemCost.cafe_id == cafe.id))}
    items = []
    for m in db.scalars(select(MenuItem).where(MenuItem.cafe_id == cafe.id).order_by(MenuItem.name)):
        left = db.scalars(select(Leftover).where(Leftover.menu_item_id == m.id).order_by(Leftover.day.desc()).limit(7)).all()
        plates, revenue = money.get(m.id, [0, 0])
        cost = costs.get(m.id)
        each = None if cost is None else (revenue / plates if plates else m.price) - cost
        items.append({"id": m.id, "name": m.name, "cost": cost, "plates": plates, "profit_each": each,
                      "make": round(sum(sold.get((m.id, d), 0) for d in use) / len(use), 1) if ready else None,
                      "left_today": next((x.quantity for x in left if x.day == today.isoformat()), None),
                      "usual_left": round(sum(x.quantity for x in left) / len(left), 1) if left else None})
    priced = [x for x in items if x["cost"] is not None]
    if len(priced) >= 2 and any(x["plates"] for x in priced):
        mid = lambda k: sorted(x[k] for x in priced)[len(priced) // 2]
        many, rich = mid("plates"), mid("profit_each")
        for x in priced:
            popular, good = x["plates"] > 0 and x["plates"] >= many, x["profit_each"] > 0 and x["profit_each"] >= rich
            x["group"] = "star" if popular and good else "price" if popular else "gem" if good else "rethink"
    return {"days": min(len(past), NEEDED_DAYS), "needed": NEEDED_DAYS, "ready": ready,
            "tomorrow": tomorrow.strftime("%A, %d %b"), "items": items}


# Food photos, resized in the browser and kept in the database.
class PhotoInput(BaseModel):
    data: str = Field(max_length=300000)

@app.put("/api/menu/{item_id}/photo")
def save_photo(item_id: int, body: PhotoInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    own_item(db, cafe, item_id)
    try:
        ok = base64.b64decode(body.data, validate=True)[:3] == b"\xff\xd8\xff"
    except ValueError:
        ok = False
    if not ok: raise HTTPException(422, "Please choose a photo")
    x = db.scalar(select(ItemPhoto).where(ItemPhoto.menu_item_id == item_id)) or ItemPhoto(menu_item_id=item_id)
    x.data = body.data; db.add(x); db.commit()
    return {"message": "Saved"}

@app.get("/photo/{item_id}")
def photo(item_id: int, db: Session = Depends(db_session)):
    x = db.scalar(select(ItemPhoto).join(MenuItem, MenuItem.id == ItemPhoto.menu_item_id).where(MenuItem.id == item_id))
    if not x: return Response(status_code=204)
    return Response(base64.b64decode(x.data), media_type="image/jpeg", headers={"Cache-Control": "no-store"})

# Dashboard numbers, all from this cafe's own records. Owner only.
@app.get("/api/dashboard")
def dashboard(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    ist = timedelta(hours=5, minutes=30); today = today_ist()
    orders = db.scalars(select(Order).where(Order.cafe_id == cafe.id, Order.status.not_in(["Cancelled","Pending"]),
                        Order.created_at > datetime.utcnow() - timedelta(days=366)).order_by(Order.id.desc())).all()
    daily, hours, now, before = {}, [0] * 24, {}, {}
    for o in orders:
        t = o.created_at + ist; age = (today - t.date()).days
        d = daily.setdefault(t.date().isoformat(), [0, 0]); d[0] += 1; d[1] += o.total
        if age < 30: hours[t.hour] += 1
        if age < 14:
            for i in o.items:
                bucket = now if age < 7 else before
                x = bucket.setdefault(i.menu_item_id, [0, i.item_name.split(" (")[0]]); x[0] += i.quantity
    top = [{"id": k, "name": v[1], "sold": v[0], "change": round((v[0] - before[k][0]) * 100 / before[k][0]) if k in before else None}
           for k, v in sorted(now.items(), key=lambda kv: -kv[1][0])[:3]]
    busy = max(range(23), key=lambda h: hours[h] + hours[h + 1]) if sum(hours) >= 20 else None
    tables = db.scalars(select(CafeTable).where(CafeTable.cafe_id == cafe.id)).all()
    active = [o for o in orders if o.status != "Served"][:3]
    return {"owner": cafe.owner_name, "cafe": cafe.name, "today": today.isoformat(), "daily": daily, "top": top, "busy": busy,
            "tables": len(tables), "active_tables": len({o.table_id for o in unbilled_orders(db, cafe.id) if o.table_id}),
            "new_orders": db.scalar(select(func.count()).select_from(Order).where(Order.cafe_id == cafe.id, Order.status == "Pending")),
            "open": [{"no": o.order_number, "status": o.status, "minutes": int((datetime.utcnow() - o.created_at).total_seconds() // 60),
                      "items": " + ".join(i.item_name for i in o.items)} for o in active],
            "menu": [m.name for m in db.scalars(select(MenuItem).where(MenuItem.cafe_id == cafe.id))]}


# Customer reviews: only for a real order of this cafe, once per order.
class ReviewInput(BaseModel):
    order_number: str = Field(max_length=40)
    stars: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=300)

@app.post("/api/public/{slug}/reviews")
def add_review(slug: str, data: ReviewInput, db: Session = Depends(db_session)):
    cafe = db.scalar(select(Cafe).where(Cafe.slug == slug))
    order = cafe and db.scalar(select(Order).where(Order.cafe_id == cafe.id, Order.order_number == data.order_number))
    if not order: raise HTTPException(404, "Order not found")
    if db.scalar(select(Review).where(Review.order_number == data.order_number)): raise HTTPException(409, "You already reviewed this order")
    db.add(Review(cafe_id=cafe.id, order_number=data.order_number, stars=data.stars, comment=data.comment.strip())); db.commit()
    return {"message": "Thank you"}

@app.get("/api/reviews")
def reviews(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    rows = db.scalars(select(Review).where(Review.cafe_id == cafe.id).order_by(Review.id.desc())).all()
    return {"average": round(sum(r.stars for r in rows) / len(rows), 1) if rows else None, "count": len(rows),
            "latest": [{"stars": r.stars, "comment": r.comment} for r in rows[:5]]}


# Account: password change and backup (owner only).
class PasswordInput(BaseModel):
    current: str
    new: str = Field(min_length=8, max_length=128)

def rows(db, model, *where):
    cols = [c.name for c in model.__table__.columns if c.name != "password_hash"]
    return [{c: getattr(x, c) for c in cols} for x in db.scalars(select(model).where(*where))]

@app.get("/api/account")
def account(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    return {"email": cafe.email, "paid_until": paid_until(db, cafe.id)}

@app.post("/api/account/password")
def change_password(data: PasswordInput, request: Request, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    key = limit_key("password", cafe.id)
    check_limit(db, key, 5, 15, "Too many wrong attempts. Try again after 15 minutes.")
    if not verify_password(data.current, cafe.password_hash):
        db.add(Attempt(key=key)); db.commit(); raise HTTPException(400, "Current password is wrong")
    cafe.password_hash = hash_password(data.new)
    mine = token_digest(request.headers["authorization"].split(" ", 1)[1])
    staff = set(db.scalars(select(SessionStaff.token_hash)))
    for s in db.scalars(select(LoginSession).where(LoginSession.cafe_id == cafe.id, LoginSession.token_hash != mine)):
        if s.token_hash not in staff: db.delete(s)
    db.commit(); return {"message": "Password changed"}

@app.get("/api/account/backup")
def backup(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    data = {m.__tablename__: rows(db, m, m.cafe_id == cafe.id) for m in (MenuItem, CafeTable, Order, Bill)}
    data["order_items"] = rows(db, OrderItem, OrderItem.order_id.in_(select(Order.id).where(Order.cafe_id == cafe.id)))
    for m in Base.registry.mappers:
        model = m.class_
        if model.__tablename__ in ("expenses", "inventory_items", "staff_members", "reviews"):
            data[model.__tablename__] = rows(db, model, model.cafe_id == cafe.id)
    return data

# Admin panel for Vikastra. Needs ADMIN_KEY (16+ characters) in the environment.
def admin(request: Request, db: Session = Depends(db_session)):
    secret, given = os.getenv("ADMIN_KEY", ""), request.headers.get("x-admin-key", "")
    if len(secret) < 16: raise HTTPException(503, "Set ADMIN_KEY (at least 16 characters) to use the admin panel")
    key = limit_key("admin", client_ip(request))
    check_limit(db, key, 5, 15, "Too many wrong attempts")
    if not hmac.compare_digest(secret.encode(), given.encode()):
        db.add(Attempt(key=key)); db.commit(); raise HTTPException(401, "Wrong admin key")
    if request.url.path not in ("/api/admin/otp", "/api/admin/verify") and not admin_code(db, "session", request.headers.get("x-admin-session", "")):
        raise HTTPException(401, "OTP sign-in needed")

@app.get("/admin")
def admin_page(): return FileResponse(BASE / "static" / "admin.html")

@app.get("/api/admin/cafes", dependencies=[Depends(admin)])
def admin_cafes(db: Session = Depends(db_session)):
    return [{"id": c.id, "name": c.name, "email": c.email, "paid_until": paid_until(db, c.id)} for c in db.scalars(select(Cafe).order_by(Cafe.id))]

@app.post("/api/admin/cafes/{cafe_id}/{action}", dependencies=[Depends(admin)])
def admin_action(cafe_id: int, action: str, db: Session = Depends(db_session)):
    c = db.get(Cafe, cafe_id)
    if not c or action not in ("approve", "extend", "block", "reset"): raise HTTPException(404, "Not found")
    paid_until(db, c.id)
    x = db.scalar(select(Subscription).where(Subscription.cafe_id == c.id))
    message = "Saved"
    if action == "approve":
        if x.paid_until == PENDING: x.paid_until = (today_ist() + timedelta(days=30)).isoformat()
    elif action == "extend":
        x.paid_until = (max(date.fromisoformat(x.paid_until), today_ist()) + timedelta(days=30)).isoformat()
    elif action == "block":
        x.paid_until = (today_ist() - timedelta(days=1)).isoformat()
    else:
        temp = secrets.token_urlsafe(9)
        c.password_hash = hash_password(temp)
        for s in db.scalars(select(LoginSession).where(LoginSession.cafe_id == c.id)): db.delete(s)
        message = f"Temporary password for {c.email}: {temp}"
    db.commit(); return {"message": message}

@app.get("/api/admin/backup", dependencies=[Depends(admin)])
def admin_backup(db: Session = Depends(db_session)):
    skip = ("login_sessions", "session_staff", "attempts")
    with engine.connect() as con:  # everything, including password hashes, so it can be restored
        return {t.name: [dict(r) for r in con.execute(select(t)).mappings()] for t in Base.metadata.sorted_tables if t.name not in skip}


# Activity log (who changed what) and security headers.
AREAS = {"menu": "menu item", "tables": "table", "orders": "order", "bills": "bill", "inventory": "stock", "staff": "staff record",
         "expenses": "expense", "logins": "staff login", "cafe-details": "bill details", "intel": "Intelligence value", "account": "account password"}

@app.middleware("http")
async def record_and_protect(request: Request, call_next):
    safe_methods = {"GET", "HEAD", "OPTIONS", "TRACE"}
    csrf_cookie = request.cookies.get("cafeos_csrf", "")
    valid_token = re.fullmatch(r"[A-Za-z0-9_-]{43}", csrf_cookie) is not None
    response = None
    if request.method not in safe_methods:
        submitted = request.headers.get("x-csrf-token", "")
        if not valid_token or not re.fullmatch(r"[A-Za-z0-9_-]{43}", submitted) or not hmac.compare_digest(csrf_cookie, submitted):
            response = JSONResponse({"detail": "CSRF token missing or invalid"}, status_code=403)
    if response is None:
        response = await call_next(request)

    if not valid_token and request.method == "GET" and (request.url.path == "/" or request.url.path == "/admin" or request.url.path == "/agent" or request.url.path.startswith(("/c/", "/d/"))):
        response.set_cookie(
            "cafeos_csrf",
            secrets.token_urlsafe(32),
            max_age=604800,
            path="/",
            secure=request.url.scheme == "https",
            httponly=False,
            samesite="lax",
        )
    cafe_id = getattr(request.state, "cafe_id", None)
    if cafe_id and request.method != "GET" and response.status_code < 300:
        parts = request.url.path.strip("/").split("/")
        area = AREAS.get(parts[1] if len(parts) > 1 else "", "data")
        verb = {"POST": "Added", "DELETE": "Removed"}.get(request.method, "Changed")
        note = getattr(request.state, "note", "")
        with Session(engine) as db:
            db.add(Activity(cafe_id=cafe_id, who=request.state.who[:140], action=f"{verb} {area} {note}".strip()[:200])); db.commit()
    h = response.headers
    h["X-Content-Type-Options"] = "nosniff"
    h["Referrer-Policy"] = "strict-origin-when-cross-origin"
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(self)"
    h["Cache-Control"] = "no-store"
    local = request.url.hostname in ("127.0.0.1", "localhost")  # VS Code preview uses a frame
    policy = ("default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; "
              "img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'")
    if not local:
        policy += "; frame-ancestors 'none'"
        h["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        h["X-Frame-Options"] = "DENY"
    h["Content-Security-Policy"] = policy
    return response

@app.get("/api/activity")
def activity(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    rows_ = db.scalars(select(Activity).where(Activity.cafe_id == cafe.id).order_by(Activity.id.desc()).limit(100))
    return [{"at": a.created_at.isoformat() + "Z", "who": a.who, "action": a.action} for a in rows_]

# Sold out: kitchen or counter can switch an item off without editing the menu.
@app.get("/api/soldout")
def soldout_list(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    return [{"id": x.id, "name": x.name, "available": x.available} for x in db.scalars(select(MenuItem).where(MenuItem.cafe_id == cafe.id).order_by(MenuItem.name))]

@app.patch("/api/soldout/{item_id}")
def soldout_toggle(item_id: int, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    x = db.scalar(select(MenuItem).where(MenuItem.id == item_id, MenuItem.cafe_id == cafe.id))
    if not x: raise HTTPException(404, "Menu item not found")
    x.available = not x.available; db.commit()
    return {"available": x.available}

@app.get("/api/public/{slug}/gst")
def public_gst(slug: str, db: Session = Depends(db_session)):
    cafe = db.scalar(select(Cafe).where(Cafe.slug == slug))
    if not cafe: raise HTTPException(404, "Cafe not found")
    return {"rate": gst_rate_of(db, cafe.id)}

# Live status for the customer, and the PDF bill behind a private link.
@app.get("/api/public/{slug}/status/{order_number}")
def public_status(slug: str, order_number: str, db: Session = Depends(db_session)):
    cafe = db.scalar(select(Cafe).where(Cafe.slug == slug))
    o = cafe and db.scalar(select(Order).where(Order.cafe_id == cafe.id, Order.order_number == order_number))
    if not o: raise HTTPException(404, "Order not found")
    bill = db.scalar(select(Bill).where(Bill.order_id == o.id))
    if not bill:
        link = db.scalar(select(BillOrder).where(BillOrder.order_id == o.id))
        bill = db.get(Bill, link.bill_id) if link else None
    return {"cafe": cafe.name, "status": o.status, "bill": bill_pdf_path(db, bill.id) if bill else None}

@app.get("/bill/{token}.pdf")
def bill_pdf(token: str, db: Session = Depends(db_session)):
    link = db.scalar(select(BillLink).where(BillLink.token == token))
    b = link and db.get(Bill, link.bill_id)
    if not b: raise HTTPException(404, "Bill not found")
    cafe = db.get(Cafe, b.cafe_id)
    d = db.scalar(select(CafeDetails).where(CafeDetails.cafe_id == cafe.id))
    clean = lambda s: str(s).encode("latin-1", "replace").decode("latin-1")
    pdf = FPDF(format="A5"); pdf.add_page()
    def line(text, size=10, style="", align="C"):
        pdf.set_font("Helvetica", style, size); pdf.multi_cell(0, 6, clean(text), align=align, new_x="LMARGIN", new_y="NEXT")
    def row(a, z, style=""):
        pdf.set_font("Helvetica", style, 10); pdf.cell(95, 7, clean(a)[:55]); pdf.cell(0, 7, clean(z), align="R", new_x="LMARGIN", new_y="NEXT")
    line(cafe.name, 16, "B")
    if d:
        for t in (d.address, d.phone, f"GSTIN: {d.gstin}" if d.gstin else ""):
            if t: line(t)
    line(f"Bill #{b.bill_no}   {(b.created_at + timedelta(hours=5, minutes=30)).strftime('%d-%m-%Y %I:%M %p')}")
    for o in [b.order, *[x.order for x in b.extra]]:
        for i in o.items: row(f"{i.item_name} x {i.quantity}", f"{i.unit_price * i.quantity:.2f}")
    pdf.ln(2); row("Subtotal", f"{b.subtotal:.2f}")
    if b.discount: row("Discount", f"-{b.discount:.2f}")
    if b.gst_rate: row(f"CGST {b.gst_rate / 2:g}%", f"{b.cgst:.2f}"); row(f"SGST {b.gst_rate / 2:g}%", f"{b.sgst:.2f}")
    row("Total (Rs.)", f"{b.total:.2f}", "B"); row("Paid by", b.method); pdf.ln(4); line("Thank you!")
    return Response(bytes(pdf.output()), media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="bill-{b.bill_no}.pdf"'})


# Admin two-step verification: a 6 digit code by email, then a 1 hour session.
class AdminCode(Base):
    __tablename__ = "admin_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    digest: Mapped[str] = mapped_column(String(64), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
AdminCode.__table__.create(engine, checkfirst=True)

def admin_code(db, kind, value):
    return db.scalar(select(AdminCode).where(AdminCode.kind == kind, AdminCode.digest == token_digest(kind + value), AdminCode.expires_at > datetime.utcnow()))

class OtpInput(BaseModel):
    code: str = Field(max_length=12)

@app.post("/api/admin/otp", dependencies=[Depends(admin)])
def admin_send_otp(db: Session = Depends(db_session)):
    user, password = os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASS", "").replace(" ", "")
    if not user or not password: raise HTTPException(503, "Set SMTP_USER and SMTP_PASS first")
    check_limit(db, limit_key("otp"), 3, 10, "Too many codes sent. Wait 10 minutes.")
    code = f"{secrets.randbelow(1000000):06d}"
    mail = EmailMessage(); mail["From"] = user; mail["To"] = os.getenv("ADMIN_EMAIL", user); mail["Subject"] = "CafeOS admin code"
    mail.set_content(f"Your CafeOS admin code is {code}. It works for 5 minutes. If you did not ask for it, change your ADMIN_KEY.")
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15) as s:
            s.login(user, password); s.send_message(mail)
    except Exception:
        raise HTTPException(502, "Could not send the email. Check SMTP_USER and SMTP_PASS.")
    for x in db.scalars(select(AdminCode).where((AdminCode.kind == "otp") | (AdminCode.expires_at < datetime.utcnow()))): db.delete(x)
    db.add_all([AdminCode(kind="otp", digest=token_digest("otp" + code), expires_at=datetime.utcnow() + timedelta(minutes=5)), Attempt(key=limit_key("otp"))]); db.commit()
    return {"message": "Code sent"}

@app.post("/api/admin/verify", dependencies=[Depends(admin)])
def admin_verify(body: OtpInput, db: Session = Depends(db_session)):
    check_limit(db, limit_key("otp-try"), 5, 10, "Too many wrong codes. Wait 10 minutes.")
    x = admin_code(db, "otp", body.code.strip())
    if not x:
        db.add(Attempt(key=limit_key("otp-try"))); db.commit(); raise HTTPException(401, "Wrong or expired code")
    db.delete(x); session = secrets.token_urlsafe(32)
    db.add(AdminCode(kind="session", digest=token_digest("session" + session), expires_at=datetime.utcnow() + timedelta(hours=1))); db.commit()
    return {"session": session}

# Puzzle offer (off by default for every cafe)
class Puzzle(Base):
    __tablename__ = "puzzle_settings"
    cafe_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    enabled: Mapped[int] = mapped_column(Integer, default=0)
    pieces: Mapped[int] = mapped_column(Integer, default=5)
    menu_item_id: Mapped[int] = mapped_column(Integer, default=0)
    since: Mapped[str] = mapped_column(String(32), default="")
class PuzzleRedeem(Base):
    __tablename__ = "puzzle_redeems"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, index=True)
    phone: Mapped[str] = mapped_column(String(10))
    pieces: Mapped[int] = mapped_column(Integer)
Base.metadata.create_all(engine, tables=[Puzzle.__table__, PuzzleRedeem.__table__])
ROLE_ACCESS["cashier"] += [("GET", r"/api/puzzle(/check)?"), ("POST", r"/api/puzzle/redeem")]
class PuzzleInput(BaseModel):
    enabled: bool
    pieces: int = Field(ge=3, le=10)
    item_ids: list[int] = Field(min_length=1, max_length=30)
    times: int = Field(default=4, ge=2, le=10)
class PuzzlePhone(BaseModel):
    phone: str = Field(max_length=20)

class PuzzleList(Base):  # foods the free item rotates through
    __tablename__ = "puzzle_lists"
    cafe_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_ids: Mapped[str] = mapped_column(String(400), default="")
Base.metadata.create_all(engine, tables=[PuzzleList.__table__])

class PuzzleClaim(Base):  # a free item that was given
    __tablename__ = "puzzle_claims"
    id: Mapped[int] = mapped_column(primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, index=True)
    phone: Mapped[str] = mapped_column(String(10))
    item_id: Mapped[int] = mapped_column(Integer)
    last_order: Mapped[int] = mapped_column(Integer)
class PuzzleRule(Base):  # spend needed, as a multiple of the free item's price
    __tablename__ = "puzzle_rules"
    cafe_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    times: Mapped[int] = mapped_column(Integer, default=4)
Base.metadata.create_all(engine, tables=[PuzzleClaim.__table__, PuzzleRule.__table__])

def piece_of(order_id, ids):  # looks random to the customer, but never changes for an order
    return ids[int(hashlib.sha256(f"piece-{order_id}".encode()).hexdigest(), 16) % len(ids)]

def puzzle_state(db, cafe_id, phone):
    p, saved, rule = db.get(Puzzle, cafe_id), db.get(PuzzleList, cafe_id), db.get(PuzzleRule, cafe_id)
    wanted = [int(i) for i in saved.item_ids.split(",") if i] if saved else []
    if p and not wanted: wanted = [p.menu_item_id]
    found = {x.id: x for x in db.scalars(select(MenuItem).where(MenuItem.cafe_id == cafe_id, MenuItem.id.in_(wanted)))}
    ids = [i for i in wanted if i in found]
    times = rule.times if rule else 4
    out = {"enabled": bool(p and p.enabled and ids), "pieces": p.pieces if p else 4, "item_ids": ids, "times": times,
           "boards": [], "ready": False, "item": "", "menu_item_id": 0, "spent": 0}
    phone = clean_phone(phone)
    if not out["enabled"]: return out
    orders, claims = [], []
    if phone:
        orders = [o for o in db.scalars(select(Order).join(OrderPhone, OrderPhone.order_id == Order.id).where(Order.cafe_id == cafe_id, OrderPhone.phone == phone, Order.status == "Served")) if o.created_at.isoformat() >= p.since]
        claims = db.scalars(select(PuzzleClaim).where(PuzzleClaim.cafe_id == cafe_id, PuzzleClaim.phone == phone)).all()
    paid_from = max((c.last_order for c in claims), default=0)
    out["spent"] = round(sum(o.total for o in orders if o.id > paid_from), 2)
    for i in ids:
        used = max((c.last_order for c in claims if c.item_id == i), default=0)
        have = min(sum(1 for o in orders if o.id > used and piece_of(o.id, ids) == i), p.pieces)
        need = max(round(found[i].price * times - out["spent"], 2), 0)
        out["boards"].append({"id": i, "name": found[i].name, "have": have, "need": need})
        if have >= p.pieces and not need and not out["ready"]:
            out.update(ready=True, item=found[i].name, menu_item_id=i)
    return out

@app.get("/api/puzzle")
def puzzle_get(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    return puzzle_state(db, cafe.id, "")
@app.put("/api/puzzle")
def puzzle_save(data: PuzzleInput, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    ids = list(dict.fromkeys(data.item_ids))
    if len(db.scalars(select(MenuItem.id).where(MenuItem.cafe_id == cafe.id, MenuItem.id.in_(ids))).all()) != len(ids): raise HTTPException(400, "Choose menu items")
    saved = db.get(PuzzleList, cafe.id) or PuzzleList(cafe_id=cafe.id)
    saved.item_ids = ",".join(map(str, ids)); db.add(saved)
    rule = db.get(PuzzleRule, cafe.id) or PuzzleRule(cafe_id=cafe.id)
    rule.times = data.times; db.add(rule)
    p = db.get(Puzzle, cafe.id)
    if not p: p = Puzzle(cafe_id=cafe.id, since=datetime.utcnow().isoformat()); db.add(p)
    p.enabled, p.pieces, p.menu_item_id = int(data.enabled), data.pieces, ids[0]
    db.commit(); return puzzle_state(db, cafe.id, "")
@app.get("/api/puzzle/check")
def puzzle_check(phone: str, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    return puzzle_state(db, cafe.id, phone)
@app.post("/api/puzzle/redeem")
def puzzle_use(data: PuzzlePhone, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    db.scalar(select(Puzzle).where(Puzzle.cafe_id == cafe.id).with_for_update())  # two counters cannot redeem together
    s = puzzle_state(db, cafe.id, data.phone)
    if not s["ready"]: raise HTTPException(400, "Puzzle is not complete")
    last = db.scalar(select(func.max(Order.id)).where(Order.cafe_id == cafe.id)) or 0
    db.add(PuzzleClaim(cafe_id=cafe.id, phone=clean_phone(data.phone), item_id=s["menu_item_id"], last_order=last)); db.commit()
    return {"message": "Redeemed", "item": s["item"]}
@app.get("/api/public/{slug}/puzzle")
def puzzle_public(slug: str, request: Request, phone: str = "", db: Session = Depends(db_session)):
    key = limit_key("puzzle", client_ip(request), slug)
    check_limit(db, key, 40, 10, "Please try again later.")
    db.add(Attempt(key=key)); db.commit()
    cafe = db.scalar(select(Cafe).where(Cafe.slug == slug))
    if not cafe: raise HTTPException(404, "Cafe not found")
    return puzzle_state(db, cafe.id, phone)

# Refuse oversized requests before reading them
@app.middleware("http")
async def limit_body(request: Request, call_next):
    size = request.headers.get("content-length", "")
    if size.isdigit() and int(size) > 4_000_000:
        return JSONResponse({"detail": "Request is too large"}, status_code=413)
    return await call_next(request)

import delivery  # delivery routes

# Food photos rarely change: let phones and the CDN keep them for a day
@app.middleware("http")
async def cache_photos(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/photo/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=86400, s-maxage=86400"
    return response

import plans  # subscription plans

# Lets the Android app open full screen without an address bar
@app.get("/.well-known/assetlinks.json")
def assetlinks():
    return [{"relation": ["delegate_permission/common.handle_all_urls"],
             "target": {"namespace": "android_app", "package_name": "com.vikastra.cafeos",
                        "sha256_cert_fingerprints": ["BA:27:4D:AB:B6:73:1C:A6:EC:23:A7:28:E0:27:CC:CB:22:91:26:58:DF:5E:E6:54:29:A7:13:71:A0:40:1E:3B"]}}]
