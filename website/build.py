# Builds the public website. Run: python3 website/build.py
import re, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent; out = root / "website"; sys.path.insert(0, str(root))
from plan_config import PLANS, PRO, SETUP_FEE
CONTACT = 'Website: <a href="https://www.vikastra.in">www.vikastra.in</a><br>Phone: <a href="tel:+918086756642">80867 56642</a>, <a href="tel:+917012845860">70128 45860</a><br>Email: <a href="mailto:cafeos.platform@gmail.com">cafeos.platform@gmail.com</a>'
def page(name, title, body):
    (out / name).write_text(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><link rel="stylesheet" href="style.css"></head><body><nav><b>CafeOS</b><a href="index.html#about">About</a><a href="index.html#features">Features</a><a href="index.html#pricing">Pricing</a><a href="index.html#team">Team</a><a href="index.html#contact">Contact</a></nav>{body}<footer>© 2027 Vikastra Technologies · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></footer></body></html>', encoding="utf-8")
cards = lambda items: '<div class="grid">' + "".join(f"<div class='card'>{i}</div>" for i in items) + "</div>"
lists = {"starter": ["Digital Menu", "Basic POS Billing", "Order Management", "Basic Dashboard", "Basic Reports"],
         "professional": ["Everything in Starter", "Kitchen Display", "QR Ordering", "Inventory Management", "Staff Management", "Sales Analytics", "Expenses", "Delivery", "Kiosk"],
         "premium": ["Everything in Professional", "Prediction & Intelligence", "Kunjappan Assistant", "Puzzle Rewards", "Priority Support", "Multi-Outlet Management (coming soon)", "Advanced Role Management (coming soon)"]}
price = ""
for key, (name, month, year) in PLANS.items():
    tag = "<em>MOST POPULAR</em>" if key == "professional" else ""
    items = "".join(f"<li>{x}</li>" for x in lists[key])
    price += f"<div class='card{' hot' if tag else ''}'>{tag}<h3>{name}</h3><h2>₹{month:,}<small>/month</small></h2><p>or ₹{year:,}/year, free setup</p><p>First monthly payment ₹{month + SETUP_FEE:,}</p><ul>{items}</ul></div>"
features = ["Digital menu", "POS billing with GST", "Order management", "Tables and QR ordering", "Kitchen display", "Inventory", "Staff logins", "Sales analytics", "Expenses", "Delivery", "Kiosk", "Reviews"]
team = [("Salman Fariz A", "Product Lead & Frontend Developer"), ("D Bhagath Baskar Unnithan", "Backend & Database"), ("Adarsh S", "Frontend & UI/UX"), ("Sneha S Lal", "Testing & QA")]
shots = sorted((out / "screenshots").glob("*.png"))
gallery = "".join(f'<img src="screenshots/{p.name}" alt="CafeOS screen">' for p in shots) or "<p>Screenshots coming soon.</p>"
page("index.html", "CafeOS — Run your café beautifully",
 '<header><h1>Run your café beautifully</h1><p>CafeOS brings billing, orders and café management together.</p><a class="btn" href="#pricing">See pricing</a>' + ((out/'downloads.html').read_text() if (out/'downloads.html').exists() else '') + '</header>'
 '<section id="about"><h2>About CafeOS</h2><p>CafeOS is café and restaurant management software made in Kerala by Vikastra Technologies.</p></section>'
 f'<section id="features"><h2>Features</h2>{cards(features)}</section><section id="screenshots"><h2>Screenshots</h2><div class="grid">{gallery}</div></section>'
 f'<section id="pricing"><h2>Pricing</h2><div class="grid">{price}</div><p>30-day free trial. No payment needed to start and no setup fee during the trial. Choose a plan after the trial. Setup fee of ₹{SETUP_FEE} is charged once on monthly plans only. GST extra where applicable.</p></section>'
 '<section id="company"><h2>About Vikastra Technologies</h2><p>A technology startup working on web and mobile apps, software, IoT projects and AI chatbots.</p></section>'
 f'<section id="team"><h2>Team</h2>{cards(f"<h3>{n}</h3><p>{r}</p>" for n, r in team)}</section>'
 f'<section id="contact"><h2>Contact</h2><p>{CONTACT or "Contact details coming soon."}</p></section>')
for name, title in (("privacy.html", "Privacy Policy"), ("terms.html", "Terms")):
    old = (root / "static" / name).read_text(encoding="utf-8")
    body = re.sub(r"<a [^>]*>.*?</a>", "", old[old.index("<h1"):]).replace("</body>", "").replace("</html>", "")
    page(name, title, f"<section>{body}</section>")
(out / "style.css").write_text("""html{scroll-behavior:smooth}body{margin:0;background:#f7f1e6;color:#17130e;font-family:Georgia,serif;line-height:1.6}
nav{position:sticky;top:0;display:flex;gap:18px;flex-wrap:wrap;padding:16px 6vw;background:#14110d}nav b{color:#d4af6a;margin-right:auto;font-size:22px}a{color:#8a6a2c}nav a,footer a{color:#f7f1e6;text-decoration:none}
header{background:#14110d;color:#f7f1e6;text-align:center;padding:90px 6vw}h1{color:#d4af6a;font-size:clamp(34px,6vw,62px);margin:0}.btn{display:inline-block;background:#d4af6a;color:#14110d;padding:13px 30px;border-radius:40px;text-decoration:none}
section{padding:46px 6vw;max-width:1100px;margin:auto}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px}
.card{background:#fff;border:1px solid #e7dcc5;border-radius:16px;padding:20px;transition:transform .25s}.card:hover{transform:translateY(-4px)}.hot{border:2px solid #d4af6a}em{color:#8a6a2c}img{width:100%;border-radius:12px}
footer{background:#14110d;color:#f7f1e6;text-align:center;padding:24px}""", encoding="utf-8")
print("website built")
