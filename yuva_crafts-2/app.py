import os
import json
from datetime import datetime
from flask import Flask, request, jsonify, session, send_from_directory
from werkzeug.utils import secure_filename
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
import razorpay

app = Flask(__name__)
# Enable CORS for local testing if frontend and backend run on different ports
CORS(app, supports_credentials=True)

# Secret key for sessions
app.secret_key = os.environ.get('SECRET_KEY', 'super-secret-yuva-key-change-in-production')

# Setup SQLite Database
basedir = os.path.abspath(os.path.dirname(__file__))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(basedir, 'yuva_crafts.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Uploads Configuration
UPLOAD_FOLDER = os.path.join(basedir, 'static', 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

db = SQLAlchemy(app)

def get_razorpay_client():
    key_id_setting = SiteSetting.query.filter_by(key='razorpay_key_id').first()
    key_secret_setting = SiteSetting.query.filter_by(key='razorpay_key_secret').first()
    
    key_id = key_id_setting.value if key_id_setting and key_id_setting.value else 'rzp_test_YourKeyIdHere123'
    key_secret = key_secret_setting.value if key_secret_setting and key_secret_setting.value else 'YourKeySecretHere4567890'
    
    return razorpay.Client(auth=(key_id, key_secret)), key_id

# -----------------
# Database Models
# -----------------
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=True)
    password = db.Column(db.String(255), nullable=True)
    phone = db.Column(db.String(20), unique=True, nullable=True)
    email = db.Column(db.String(120), unique=True, nullable=True)
    is_admin = db.Column(db.Boolean, default=False)
    orders = db.relationship('Order', backref='user', lazy=True)

class SiteSetting(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(100), unique=True, nullable=False)
    value = db.Column(db.Text, nullable=True)

class Product(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=True)
    price = db.Column(db.Float, nullable=False)
    image_url = db.Column(db.String(500), nullable=True)
    category = db.Column(db.String(50), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Order(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    razorpay_order_id = db.Column(db.String(100), nullable=True)
    customer_name = db.Column(db.String(100), nullable=False)
    address = db.Column(db.Text, nullable=False)
    payment_method = db.Column(db.String(50), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(50), default='pending')
    product_id = db.Column(db.Integer, db.ForeignKey('product.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=True)
    product = db.relationship('Product', backref=db.backref('product_orders', lazy=True))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

# -----------------
# Routes
# -----------------

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:path>')
def static_files(path):
    if os.path.exists(os.path.join('.', path)):
        return send_from_directory('.', path)
    return "Not Found", 404

# AUTH
@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    email = data.get('email', '').strip()
    phone = data.get('phone', '').strip()
    
    if not email or not phone:
        return jsonify({"success": False, "message": "Email and Phone are required"}), 400
        
    if User.query.filter((User.email == email) | (User.phone == phone)).first():
        return jsonify({"success": False, "message": "Account already exists"}), 400
        
    user = User(email=email, phone=phone, is_admin=False)
    db.session.add(user)
    db.session.commit()
    
    session['user_id'] = user.id
    session['is_admin'] = False
    return jsonify({"success": True, "message": "Registered successfully"})

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    if 'username' in data and 'password' in data:
        username = data.get('username', '').strip()
        password = data.get('password', '').strip()
        user = User.query.filter_by(username=username).first()
        if user and user.password == password and user.is_admin:
            session['user_id'] = user.id
            session['is_admin'] = True
            return jsonify({"success": True, "message": "Logged in", "is_admin": True})
        return jsonify({"success": False, "message": "Invalid admin credentials"}), 401
    
    email = data.get('email', '').strip()
    phone = data.get('phone', '').strip()
    
    user = User.query.filter_by(email=email, phone=phone, is_admin=False).first()
    if user:
        session['user_id'] = user.id
        session['is_admin'] = False
        return jsonify({"success": True, "message": "Logged in successfully", "is_admin": False})
    return jsonify({"success": False, "message": "Invalid email or phone"}), 401

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.pop('user_id', None)
    session.pop('is_admin', None)
    return jsonify({"success": True, "message": "Logged out"})

@app.route('/api/auth/check', methods=['GET'])
def check_auth():
    if 'user_id' in session:
        return jsonify({"authenticated": True, "is_admin": session.get('is_admin', False)})
    return jsonify({"authenticated": False})

# SETTINGS
@app.route('/api/settings', methods=['GET'])
def get_settings():
    settings = SiteSetting.query.all()
    return jsonify({s.key: s.value for s in settings})

@app.route('/api/settings', methods=['POST'])
def update_settings():
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
    
    data = request.json
    for key, value in data.items():
        setting = SiteSetting.query.filter_by(key=key).first()
        if setting:
            setting.value = value
        else:
            db.session.add(SiteSetting(key=key, value=value))
    db.session.commit()
    return jsonify({"success": True})

# UPLOAD
@app.route('/api/upload', methods=['POST'])
def upload_file():
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
        
    if 'file' not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
    if file and allowed_file(file.filename):
        filename = secure_filename(f"{datetime.now().timestamp()}_{file.filename}")
        file.save(os.path.join(app.config['UPLOAD_FOLDER'], filename))
        return jsonify({"success": True, "url": f"static/uploads/{filename}"})
    return jsonify({"error": "File type not allowed"}), 400

# PRODUCTS
@app.route('/api/products', methods=['GET'])
def get_products():
    category = request.args.get('category')
    query = Product.query
    if category and category.lower() != 'all':
        query = query.filter_by(category=category)
    products = query.order_by(Product.created_at.desc()).all()
    
    return jsonify([{
        "id": str(p.id),
        "name": p.name,
        "description": p.description,
        "price": p.price,
        "image": p.image_url,
        "category": p.category
    } for p in products])

@app.route('/api/products', methods=['POST'])
def add_product():
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
    
    data = request.json
    new_product = Product(
        name=data['name'],
        description=data.get('desc', ''),
        price=float(data['price']),
        image_url=data.get('image', ''),
        category=data.get('category', 'Uncategorized')
    )
    db.session.add(new_product)
    db.session.commit()
    return jsonify({"success": True, "id": str(new_product.id)}), 201

@app.route('/api/products/<int:id>', methods=['DELETE'])
def delete_product(id):
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
    
    product = Product.query.get_or_404(id)
    db.session.delete(product)
    db.session.commit()
    return jsonify({"success": True})

# CHECKOUT
@app.route('/api/checkout/create_order', methods=['POST'])
def create_order():
    data = request.json
    product_id = data.get('product_id')
    payment_method = data.get('payment_method')
    user_id = session.get('user_id')
    
    product = Product.query.get_or_404(int(product_id))
    amount_in_paise = int(product.price * 100)
    
    new_order = Order(
        customer_name=data['customerName'],
        address=data['address'],
        payment_method=payment_method,
        amount=product.price,
        product_id=product.id,
        user_id=user_id,
        status='pending'
    )
    
    if payment_method == 'online':
        razorpay_client, key_id = get_razorpay_client()
        if key_id == 'rzp_test_YourKeyIdHere123' or not key_id:
            new_order.status = 'paid'
            db.session.add(new_order)
            db.session.commit()
            return jsonify({"success": True, "method": "online", "mock": True, "order_db_id": new_order.id})

        try:
            rzp_order = razorpay_client.order.create({
                "amount": amount_in_paise,
                "currency": "INR",
                "receipt": f"receipt_{datetime.now().timestamp()}"
            })
            new_order.razorpay_order_id = rzp_order['id']
            db.session.add(new_order)
            db.session.commit()
            return jsonify({
                "success": True,
                "method": "online",
                "mock": False,
                "razorpay_order_id": rzp_order['id'],
                "amount": amount_in_paise,
                "key": key_id,
                "order_db_id": new_order.id
            })
        except Exception as e:
            return jsonify({"success": False, "error": str(e)}), 500
    else:
        new_order.status = 'processing'
        db.session.add(new_order)
        db.session.commit()
        return jsonify({"success": True, "method": "cod", "order_db_id": new_order.id})

@app.route('/api/checkout/verify_payment', methods=['POST'])
def verify_payment():
    data = request.json
    try:
        razorpay_client, _ = get_razorpay_client()
        razorpay_client.utility.verify_payment_signature({
            'razorpay_order_id': data['razorpay_order_id'],
            'razorpay_payment_id': data['razorpay_payment_id'],
            'razorpay_signature': data['razorpay_signature']
        })
        order = Order.query.filter_by(razorpay_order_id=data['razorpay_order_id']).first()
        if order:
            order.status = 'paid'
            db.session.commit()
            return jsonify({"success": True})
        return jsonify({"success": False, "error": "Order not found"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": "Invalid signature"}), 400

# ORDERS & TRACKING
@app.route('/api/orders', methods=['GET'])
def get_orders():
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
    
    orders = Order.query.order_by(Order.created_at.desc()).all()
    return jsonify([{
        "id": f"ORD-{o.id}",
        "db_id": o.id,
        "razorpay_order_id": o.razorpay_order_id,
        "customer_name": o.customer_name,
        "gift_name": o.product.name,
        "amount": o.amount,
        "payment_method": o.payment_method,
        "status": o.status,
        "date": o.created_at.isoformat()
    } for o in orders])

@app.route('/api/orders/<int:id>/status', methods=['POST'])
def update_order_status(id):
    if not session.get('is_admin'):
        return jsonify({"error": "Unauthorized"}), 403
    
    order = Order.query.get_or_404(id)
    order.status = request.json.get('status', order.status)
    db.session.commit()
    return jsonify({"success": True})

@app.route('/api/track/<string:order_code>', methods=['GET'])
def track_order(order_code):
    try:
        order_id = int(order_code.replace("ORD-", ""))
        order = Order.query.get(order_id)
        if order:
            return jsonify({"success": True, "status": order.status, "gift_name": order.product.name, "amount": order.amount})
        return jsonify({"success": False, "error": "Order not found"}), 404
    except:
        return jsonify({"success": False, "error": "Invalid order code"}), 400
        
@app.route('/api/my-orders', methods=['GET'])
def get_my_orders():
    if 'user_id' not in session:
        return jsonify({"error": "Unauthorized"}), 401
        
    orders = Order.query.filter_by(user_id=session['user_id']).order_by(Order.created_at.desc()).all()
    return jsonify([{
        "id": f"ORD-{o.id}",
        "gift_name": o.product.name,
        "amount": o.amount,
        "status": o.status,
        "date": o.created_at.isoformat()
    } for o in orders])

def init_db():
    with app.app_context():
        db.create_all()
        
        if not User.query.filter_by(username='admin').first():
            admin = User(username='admin', password='password', is_admin=True)
            db.session.add(admin)
            
            p1 = Product(name='Luxury Marble Desk Organizer', description='A refined marble desk set for the discerning executive.', price=2500.0, image_url='static/images/prod_1.jpg', category='Corporate Events')
            p2 = Product(name='Artisan Leather Travel Wallet', description='Handcrafted genuine leather wallet for elevated journeys.', price=1800.0, image_url='static/images/prod_2.jpg', category='For Him')
            db.session.add(p1)
            db.session.add(p2)
            
        if SiteSetting.query.count() == 0:
            db.session.add(SiteSetting(key='phone', value='+91 9910644899'))
            db.session.add(SiteSetting(key='email', value='support@yuvareturngifts.com'))
            db.session.add(SiteSetting(key='instagram', value='#'))
            db.session.add(SiteSetting(key='facebook', value='#'))
            
        db.session.commit()

if __name__ == '__main__':
    init_db()
    app.run(port=8000, debug=True)
