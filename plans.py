# Plans and feature permissions. A cafe without a plan (trial or older customer) keeps every feature.
import re
from datetime import date, timedelta
from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import Integer, String, select
from sqlalchemy.orm import Mapped, mapped_column, Session
from main import app, Base, engine, db_session, current_cafe, admin, Cafe, LoginSession, Subscription, ROLE_ACCESS, PENDING, token_digest, paid_until, today_ist
from plan_config import PLANS, FEATURES, DEFAULTS, SETUP_FEE

class CafePlan(Base):
    __tablename__ = "cafe_plans"
    cafe_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plan: Mapped[str] = mapped_column(String(20))
    cycle: Mapped[str] = mapped_column(String(10))
    setup_paid: Mapped[int] = mapped_column(Integer, default=0)
class PlanFeatures(Base):
    __tablename__ = "plan_features"
    plan: Mapped[str] = mapped_column(String(20), primary_key=True)
    features: Mapped[str] = mapped_column(String(400), default="")
Base.metadata.create_all(engine, tables=[CafePlan.__table__, PlanFeatures.__table__])
for role in ROLE_ACCESS: ROLE_ACCESS[role] += [("GET", r"/api/plan")]

RULES = [("kitchen", r"/api/kitchen/"), ("inventory", r"/api/inventory"), ("staff", r"/api/(staff|logins)"), ("analytics", r"/api/analytics"),
         ("expenses", r"/api/expenses"), ("delivery", r"/api/(public/[^/]+/)?delivery"), ("predictions", r"/api/predictions"),
         ("intel", r"/api/intel"), ("puzzle", r"/api/(public/[^/]+/)?puzzle"), ("qr_ordering", r"/api/public/[^/]+/orders$")]

def plan_features(db, plan):
    row = db.get(PlanFeatures, plan)
    return DEFAULTS[plan] if row is None else [f for f in row.features.split(",") if f in FEATURES]
def allowed(db, cafe_id):
    row = db.get(CafePlan, cafe_id)
    return list(FEATURES) if not row else plan_features(db, row.plan)
def cafe_id_for(db, request):
    m = re.match(r"/api/public/([^/]+)/", request.url.path)
    if m: return db.scalar(select(Cafe.id).where(Cafe.slug == m[1]))
    token = request.headers.get("authorization", "").split(" ", 1)[-1]
    if not token: return None
    return db.scalar(select(LoginSession.cafe_id).where(LoginSession.token_hash.in_([token_digest(token), token_digest("staff:" + token)])))

@app.middleware("http")
async def enforce_plan(request: Request, call_next):
    feature = next((f for f, path in RULES if re.match(path, request.url.path)), None)
    if feature:
        with Session(engine) as db:
            cafe_id = cafe_id_for(db, request)
            if cafe_id and feature not in allowed(db, cafe_id):
                return JSONResponse({"detail": f"{FEATURES[feature]} is not part of this cafe's plan"}, status_code=403)
    return await call_next(request)

@app.get("/api/plan")
def my_plan(cafe: Cafe = Depends(current_cafe), db: Session = Depends(db_session)):
    row, have = db.get(CafePlan, cafe.id), allowed(db, cafe.id)
    return {"plan": row.plan if row else "", "off": [f for f in FEATURES if f not in have]}

class Features(BaseModel):
    features: list[str]
class Assign(BaseModel):
    plan: str
    cycle: str

@app.get("/api/admin/plans", dependencies=[Depends(admin)])
def admin_plans(db: Session = Depends(db_session)):
    cafes = {r.cafe_id: {"plan": r.plan, "cycle": r.cycle} for r in db.scalars(select(CafePlan))}
    return {"features": FEATURES, "plans": {k: plan_features(db, k) for k in PLANS}, "cafes": cafes}
@app.put("/api/admin/plans/{plan}", dependencies=[Depends(admin)])
def save_features(plan: str, data: Features, db: Session = Depends(db_session)):
    if plan not in PLANS or any(f not in FEATURES for f in data.features): raise HTTPException(422, "Unknown plan or feature")
    row = db.get(PlanFeatures, plan) or PlanFeatures(plan=plan)
    row.features = ",".join(data.features); db.add(row); db.commit()
    return {"message": "Saved"}
@app.post("/api/admin/plan/{cafe_id}", dependencies=[Depends(admin)])
def assign_plan(cafe_id: int, data: Assign, db: Session = Depends(db_session)):
    if data.plan not in PLANS or data.cycle not in ("monthly", "annual") or not db.get(Cafe, cafe_id): raise HTTPException(422, "Check cafe, plan and cycle")
    paid_until(db, cafe_id)
    sub = db.scalar(select(Subscription).where(Subscription.cafe_id == cafe_id).with_for_update())
    if sub.paid_until == PENDING: raise HTTPException(400, "Approve the cafe first")
    row = db.get(CafePlan, cafe_id) or CafePlan(cafe_id=cafe_id, setup_paid=0)
    annual = data.cycle == "annual"
    setup = 0 if annual or row.setup_paid else SETUP_FEE
    amount = PLANS[data.plan][2 if annual else 1] + setup
    row.plan, row.cycle, row.setup_paid = data.plan, data.cycle, 1
    sub.paid_until = (max(date.fromisoformat(sub.paid_until), today_ist()) + timedelta(days=365 if annual else 30)).isoformat()
    db.add(row); db.commit()
    return {"amount": amount, "setup": setup, "paid_until": sub.paid_until}
