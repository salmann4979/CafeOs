# One place for prices and features (used by the app and the website)
SETUP_FEE = 999  # once only, monthly plans only
PLANS = {"starter": ("Starter", 500, 5000), "professional": ("Professional", 999, 9990), "premium": ("Premium", 1999, 19990)}
PRO = {"kitchen": "Kitchen Display", "qr_ordering": "QR Ordering", "inventory": "Inventory Management", "staff": "Staff Management",
       "analytics": "Sales Analytics", "expenses": "Expenses", "delivery": "Delivery", "kiosk": "Kiosk"}
PREMIUM = {"predictions": "Prediction", "intel": "Intelligence", "kunjappan": "Kunjappan Assistant", "puzzle": "Puzzle Rewards"}
FEATURES = {**PRO, **PREMIUM}
DEFAULTS = {"starter": [], "professional": list(PRO), "premium": list(FEATURES)}
