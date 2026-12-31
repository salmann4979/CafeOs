# Delivery orders and agent location. Off for every cafe until the owner turns it on.
import re, secrets
from datetime import datetime
from fastapi import Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import Integer, String, select
from sqlalchemy.orm import Mapped, mapped_column, Session
from main import (app, Base, engine, db_session, current_cafe, Cafe, Order, OrderItem, OrderPhone, MenuItem, SessionStaff, StaffLogin, Attempt,
                  ROLE_ACCESS, BASE, token_digest, limit_key, client_ip, check_limit, clean_phone, paid_until, today_ist)

class DeliveryOn(Base):
    __tablename__ = "delivery_settings"
    cafe_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    enabled: Mapped[int] = mapped_column(Integer, default=0)
class Delivery(Base):
    __tablename__ = "deliveries"
    order_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    cafe_id: Mapped[int] = mapped_column(Integer, index=True)
    token: Mapped[str] = mapped_column(String(48), unique=True)
    address: Mapped[str] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(12), default="Waiting")  # Waiting, Assigned, Out, Delivered
    agent_id: Mapped[int] = mapped_column(Integer, default=0)
    agent_name: Mapped[str] = mapped_column(String(120), default="")
    agent_phone: Mapped[str] = mapped_column(String(10), default="")
    eta: Mapped[str] = mapped_column(String(32), default="")
    note: Mapped[str] = mapped_column(String(200), default="")
    place: Mapped[str] = mapped_column(String(48), default="")
    seen: Mapped[str] = mapped_column(String(32), default="")
Base.metadata.create_all(engine, tables=[DeliveryOn.__table__, Delivery.__table__])
ROLE_ACCESS["delivery"] = [("GET", r"/api/auth/me"), ("GET|POST", r"/api/delivery(/.*)?")]

class Line(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1, le=20)
class NewDelivery(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(max_length=20)
    address: str = Field(min_length=8, max_length=300)
    items: list[Line] = Field(min_length=1, max_length=30)
class Toggle(BaseModel):
    enabled: bool
class Update(BaseModel):
    action: str
    phone: str = Field(default="", max_length=20)
    minutes: int = Field(default=30, ge=5, le=180)
    note: str = Field(default="", max_length=200)
class Spot(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

def shop_for(db, slug):
    cafe = db.scalar(select(Cafe).where(Cafe.slug == slug))
    if not cafe: raise HTTPException(404, "Cafe not found")
    on = db.get(DeliveryOn, cafe.id)
    return cafe, bool(on and on.enabled and paid_until(db, cafe.id) >= today_ist().isoformat())

def staff_id(request, db):
    token = request.headers.get("authorization", "").split(" ", 1)[-1]
    row = db.scalar(select(SessionStaff).where(SessionStaff.token_hash.in_([token_digest(token), token_digest("staff:" + token)])))
    return row.staff_login_id if row else 0

@app.get("/d/{slug}")
def delivery_page(slug: str): return FileResponse(BASE / "static" / "delivery.html")
@app.get("/agent")
def agent_page(): return FileResponse(BASE / "static" / "delivery.html")

@app.get("/api/public/{slug}/delivery")
def delivery_menu(slug: str, db: Session = Depends(db_session)):
    cafe, on = shop_for(db, slug)
    items = db.scalars(select(MenuItem).where(MenuItem.cafe_id == cafe.id, MenuItem.available == True).order_by(MenuItem.category, MenuItem.name)) if on else []
    return {"cafe": cafe.name, "enabled": on, "items": [{"id": x.id, "name": x.name, "price": x.price} for x in items]}

@app.post("/api/public/{slug}/delivery")
def delivery_order(slug: str, data: NewDelivery, request: Request, db: Session = Depends(db_session)):
    key = limit_key("delivery", client_ip(request), slug)
    check_limit(db, key, 5, 10, "Too many orders. Please call the cafe.")
    db.add(Attempt(key=key)); db.commit()
    cafe, on = shop_for(db, slug)
    if not on: raise HTTPException(403, "Delivery is coming soon")
    phone = clean_phone(data.phone)
    if not phone: raise HTTPException(422, "Enter a 10 digit mobile number")
    rows, total = [], 0.0
    for line in data.items:
        item = db.scalar(select(MenuItem).where(MenuItem.id == line.menu_item_id, MenuItem.cafe_id == cafe.id, MenuItem.available == True))
        if not item: raise HTTPException(400, "An item is not available")
        rows.append((item, line.quantity)); total += item.price * line.quantity
    order = Order(cafe_id=cafe.id, order_number="D" + secrets.token_hex(8).upper(), customer_name=f"Delivery: {data.name.strip()}"[:100], status="Pending", total=round(total, 2))
    db.add(order); db.flush()
    for item, qty in rows: db.add(OrderItem(order_id=order.id, menu_item_id=item.id, item_name=item.name, quantity=qty, unit_price=item.price))
    token = secrets.token_urlsafe(24)
    db.add(OrderPhone(order_id=order.id, phone=phone)); db.add(Delivery(order_id=order.id, cafe_id=cafe.id, token=token, address=data.address.strip()))
    db.commit()
    return {"token": token, "total": order.total}

@app.get("/api/public/{slug}/track/{token}")
def delivery_track(slug: str, token: str, db: Session = Depends(db_session)):
    cafe, _ = shop_for(db, slug)
    d = db.scalar(select(Delivery).where(Delivery.token == token, Delivery.cafe_id == cafe.id))
    if not d: raise HTTPException(404, "Order not found")
    out = d.status == "Out"
    return {"status": d.status, "kitchen": db.get(Order, d.order_id).status, "agent": d.agent_name, "phone": d.agent_phone if out else "",
            "eta": d.eta if out else "", "note": d.note if out else "", "place": d.place if out else "", "seen": d.seen if out else ""}

@app.get("/api/delivery")
def delivery_list(request: Request, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    me, on = staff_id(request, db), db.get(DeliveryOn, cafe.id)
    role, out = getattr(cafe, "role", "owner") or "owner", []
    for d in db.scalars(select(Delivery).where(Delivery.cafe_id == cafe.id).order_by(Delivery.order_id.desc()).limit(50)):
        o = db.get(Order, d.order_id)
        if o.status in ("Pending", "Cancelled") and role == "delivery": continue
        if role == "delivery" and d.agent_id not in (0, me): continue
        if role == "delivery" and d.status == "Delivered": continue
        phone = db.scalar(select(OrderPhone.phone).where(OrderPhone.order_id == o.id))
        out.append({"id": o.id, "name": o.customer_name, "phone": phone, "address": d.address, "total": o.total, "kitchen": o.status, "status": d.status,
                    "agent": d.agent_name, "at": o.created_at.isoformat() + "Z", "items": ", ".join(f"{i.quantity} {i.item_name}" for i in o.items)})
    return {"role": role, "slug": cafe.slug, "enabled": bool(on and on.enabled), "orders": out}

@app.post("/api/delivery/settings")
def delivery_toggle(data: Toggle, request: Request, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    if staff_id(request, db): raise HTTPException(403, "Only the owner can change this")
    row = db.get(DeliveryOn, cafe.id) or DeliveryOn(cafe_id=cafe.id)
    row.enabled = int(data.enabled); db.add(row); db.commit()
    return {"enabled": data.enabled}

def mine(db, cafe, order_id, me):
    d = db.scalar(select(Delivery).where(Delivery.order_id == order_id, Delivery.cafe_id == cafe.id).with_for_update())
    if not d: raise HTTPException(404, "Order not found")
    if me and d.agent_id not in (0, me): raise HTTPException(403, "Another agent has this order")
    return d

@app.post("/api/delivery/{order_id}")
def delivery_update(order_id: int, data: Update, request: Request, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    from datetime import timedelta
    me = staff_id(request, db); d = mine(db, cafe, order_id, me); o = db.get(Order, order_id)
    if o.status in ("Pending", "Cancelled"): raise HTTPException(400, "The cafe has not accepted this order")
    if d.status == "Delivered": raise HTTPException(400, "Already delivered")
    if data.action == "start":
        phone = clean_phone(data.phone)
        if not phone: raise HTTPException(422, "Enter your 10 digit mobile number")
        d.agent_id, d.agent_phone, d.status = me, phone, "Out"
        d.agent_name = db.get(StaffLogin, me).name if me else cafe.name
        d.eta = (datetime.utcnow() + timedelta(minutes=data.minutes)).isoformat() + "Z"; d.note = data.note.strip()
    elif data.action == "delay":
        d.eta = (datetime.utcnow() + timedelta(minutes=data.minutes)).isoformat() + "Z"; d.note = data.note.strip()
    elif data.action == "done":
        d.status, d.place, d.seen, o.status = "Delivered", "", "", "Served"
    else: raise HTTPException(422, "Unknown action")
    db.commit(); return {"status": d.status}

@app.post("/api/delivery/{order_id}/location")
def delivery_location(order_id: int, spot: Spot, request: Request, cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    d = mine(db, cafe, order_id, staff_id(request, db))
    if d.status == "Out":
        d.place, d.seen = f"{spot.lat:.6f},{spot.lng:.6f}", datetime.utcnow().isoformat() + "Z"; db.commit()
    return {"ok": True}
