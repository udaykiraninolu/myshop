
/* =====================================================
   MYSHOP ECOMMERCE BACKEND
   Node.js + Express + MongoDB Atlas
   Authentication: JWT + bcryptjs
===================================================== */

import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// =====================================================
// 1. MIDDLEWARE
// =====================================================

const allowedOrigins = [
  "http://192.168.1.20:5500",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];


app.use(cors({
    origin: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json());
// =====================================================
// 2. DATABASE MODELS
// =====================================================

// USER MODEL

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    identifier: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: true,
        select: false
    },
    role: {
        type: String,
        enum: ["customer", "admin"],
        default: "customer"
    },
    phone: {
        type: String,
        default: "",
        trim: true
    }
}, { timestamps: true });

const User = mongoose.model("User", userSchema);


// PRODUCT MODEL

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ""
    },
    category: {
        type: String,
        default: "General",
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    stock: {
        type: Number,
        default: 0,
        min: 0
    },
    imageUrl: {
        type: String,
        default: ""
    },
    icon: {
        type: String,
        default: "🛍️"
    },
    active: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

const Product = mongoose.model("Product", productSchema);


// CART MODEL

const cartSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },
        qty: {
            type: Number,
            required: true,
            min: 1
        }
    }]
}, { timestamps: true });

const Cart = mongoose.model("Cart", cartSchema);


// ORDER MODEL

const orderSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product"
        },
        name: {
            type: String,
            required: true
        },
        price: {
            type: Number,
            required: true
        },
        qty: {
            type: Number,
            required: true
        }
    }],
    total: {
        type: Number,
        required: true,
        min: 0
    },
    customerName: {
        type: String,
        required: true
    },
    customerEmail: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        required: true
    },
    deliveryAddress: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ["Processing", "Shipped", "Delivered", "Cancelled"],
        default: "Processing"
    }
}, { timestamps: true });

const Order = mongoose.model("Order", orderSchema);


// LOGIN HISTORY MODEL

const loginHistorySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    identifier: {
        type: String,
        default: ""
    },
    success: {
        type: Boolean,
        default: false
    },
    ip: {
        type: String,
        default: ""
    },
    userAgent: {
        type: String,
        default: ""
    }
}, { timestamps: true });

const LoginHistory = mongoose.model(
    "LoginHistory",
    loginHistorySchema
);


// =====================================================
// 3. COMMON HELPERS
// =====================================================

function publicUser(user) {
    return {
        id: user._id,
        name: user.name,
        identifier: user.identifier,
        role: user.role,
        phone: user.phone || ""
    };
}

function createToken(user) {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is missing.");
    }

    return jwt.sign(
        {
            id: user._id.toString(),
            role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
    );
}

function validObjectId(id) {
    return mongoose.isValidObjectId(id);
}

function recordLogin(req, identifier, success, userId = null) {
    LoginHistory.create({
        userId,
        identifier: String(identifier || "").toLowerCase().trim(),
        success,
        ip: req.ip || "",
        userAgent: req.headers["user-agent"] || ""
    }).catch(error => {
        console.error("Login history error:", error.message);
    });
}

function asyncRoute(handler) {
    return (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}


// =====================================================
// 4. AUTHENTICATION MIDDLEWARE
// =====================================================

const requireAuth = asyncRoute(async (req, res, next) => {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const token = authorization.split(" ")[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User account not found."
            });
        }

        req.user = {
            id: user._id.toString(),
            role: user.role
        };

        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired login. Please log in again."
        });
    }
});

const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Admin access required."
        });
    }

    next();
};


// =====================================================
// 5. HEALTH CHECK
// =====================================================

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "MyShop API is running.",
        database: mongoose.connection.readyState === 1
            ? "Connected"
            : "Disconnected"
    });
});


// =====================================================
// 6. CUSTOMER REGISTRATION
// =====================================================

app.post("/api/auth/register", asyncRoute(async (req, res) => {
    const { name, identifier, password } = req.body;

    if (!name || !identifier || !password) {
        return res.status(400).json({
            success: false,
            message: "Name, email/mobile and password are required."
        });
    }

    const cleanName = String(name).trim();
    const cleanIdentifier = String(identifier).trim().toLowerCase();

    if (cleanName.length < 2) {
        return res.status(400).json({
            success: false,
            message: "Name must contain at least 2 characters."
        });
    }

    if (String(password).length < 8) {
        return res.status(400).json({
            success: false,
            message: "Password must contain at least 8 characters."
        });
    }

    const existingUser = await User.findOne({
        identifier: cleanIdentifier
    });

    if (existingUser) {
        return res.status(409).json({
            success: false,
            message: "This email or mobile number is already registered."
        });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
        name: cleanName,
        identifier: cleanIdentifier,
        passwordHash,
        role: "customer"
    });

    res.status(201).json({
        success: true,
        message: "Registration successful.",
        token: createToken(user),
        user: publicUser(user)
    });
}));


// =====================================================
// 7. LOGIN
// =====================================================

app.post("/api/auth/login", asyncRoute(async (req, res) => {
    const { identifier, email, password } = req.body;

    const loginIdentifier = String(
        identifier || email || ""
    ).trim().toLowerCase();

    if (!loginIdentifier || !password) {
        return res.status(400).json({
            success: false,
            message: "Email/mobile and password are required."
        });
    }

    const user = await User.findOne({
        identifier: loginIdentifier
    }).select("+passwordHash");

    if (!user) {
        recordLogin(req, loginIdentifier, false);

        return res.status(401).json({
            success: false,
            message: "Invalid email/mobile or password."
        });
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
    );

    if (!passwordMatches) {
        recordLogin(req, loginIdentifier, false, user._id);

        return res.status(401).json({
            success: false,
            message: "Invalid email/mobile or password."
        });
    }

    recordLogin(req, loginIdentifier, true, user._id);

    res.json({
        success: true,
        message: "Login successful.",
        token: createToken(user),
        user: publicUser(user)
    });
}));


// =====================================================
// 8. VERIFY CURRENT USER
// =====================================================

app.get("/api/auth/me", requireAuth, asyncRoute(async (req, res) => {
    const user = await User.findById(req.user.id);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found."
        });
    }

    res.json({
        success: true,
        user: publicUser(user)
    });
}));


// =====================================================
// 9. GET PRODUCTS
app.get("/api/products", async (req, res) => {
    try {
        const products = await Product.find({ active: { $ne: false } });

        res.json({
            success: true,
            products
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to load products."
        });
    }
});
// =====================================================
// 10. GET CUSTOMER CART
// =====================================================

app.get("/api/cart", requireAuth, asyncRoute(async (req, res) => {
    let cart = await Cart.findOne({
        userId: req.user.id
    }).populate("items.productId");

    if (!cart) {
        cart = await Cart.create({
            userId: req.user.id,
            items: []
        });
    }

    const items = cart.items
        .filter(item => item.productId && item.productId.active)
        .map(item => {
            const product = item.productId;

            return {
                productId: product,
                product,
                qty: item.qty,
                subtotal: product.price * item.qty
            };
        });

    const total = items.reduce(
        (sum, item) => sum + item.subtotal,
        0
    );

    res.json({
        success: true,
        cart: { items, total }
    });
}));


// =====================================================
// 11. ADD PRODUCT TO CART
// =====================================================

app.post("/api/cart/items", requireAuth, asyncRoute(async (req, res) => {
    const { productId } = req.body;
    const qty = Number(req.body.qty ?? 1);

    if (!validObjectId(productId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid product ID."
        });
    }

    if (!Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({
            success: false,
            message: "Quantity must be a positive whole number."
        });
    }

    const product = await Product.findOne({
        _id: productId,
        active: { $ne: false }
    });

    if (!product) {
        return res.status(404).json({
            success: false,
            message: "Product not found."
        });
    }

    if (product.stock < qty) {
        return res.status(400).json({
            success: false,
            message: "Not enough stock available."
        });
    }

    let cart = await Cart.findOne({
        userId: req.user.id
    });

    if (!cart) {
        cart = await Cart.create({
            userId: req.user.id,
            items: []
        });
    }

    const existingItem = cart.items.find(
        item => item.productId.toString() === productId
    );

    if (existingItem) {
        if (existingItem.qty + qty > product.stock) {
            return res.status(400).json({
                success: false,
                message: "Requested quantity exceeds available stock."
            });
        }

        existingItem.qty += qty;
    } else {
        cart.items.push({ productId, qty });
    }

    await cart.save();

    res.json({
        success: true,
        message: "Product added to cart.",
        cart
    });
}));


// =====================================================
// 12. UPDATE CART QUANTITY
// =====================================================

app.patch(
    "/api/cart/items/:productId",
    requireAuth,
    asyncRoute(async (req, res) => {
        const { productId } = req.params;
        const qty = Number(req.body.qty);

        if (!validObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        if (!Number.isInteger(qty) || qty < 1) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be at least 1."
            });
        }

        const product = await Product.findOne({
            _id: productId,
            active: { $ne: false }
        });

        if (!product || qty > product.stock) {
            return res.status(400).json({
                success: false,
                message: "Product unavailable or insufficient stock."
            });
        }

        const cart = await Cart.findOne({
            userId: req.user.id
        });

        if (!cart) {
            return res.status(404).json({
                success: false,
                message: "Cart not found."
            });
        }

        const item = cart.items.find(
            item => item.productId.toString() === productId
        );

        if (!item) {
            return res.status(404).json({
                success: false,
                message: "Product is not in your cart."
            });
        }

        item.qty = qty;
        await cart.save();

        res.json({
            success: true,
            message: "Cart quantity updated."
        });
    })
);


// =====================================================
// 13. REMOVE CART ITEM
// =====================================================

app.delete(
    "/api/cart/items/:productId",
    requireAuth,
    asyncRoute(async (req, res) => {
        const { productId } = req.params;

        if (!validObjectId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const cart = await Cart.findOne({
            userId: req.user.id
        });

        if (!cart) {
            return res.status(404).json({
                success: false,
                message: "Cart not found."
            });
        }

        cart.items = cart.items.filter(
            item => item.productId.toString() !== productId
        );

        await cart.save();

        res.json({
            success: true,
            message: "Product removed from cart."
        });
    })
);


// =====================================================
// 14. PLACE ORDER
// =====================================================

app.post("/api/orders", requireAuth, asyncRoute(async (req, res) => {
    const {
        customerName,
        customerEmail,
        phone,
        house,
        street,
        landmark,
        city,
        state,
        pincode,
        instructions
    } = req.body;

    const requiredFields = {
        customerName,
        customerEmail,
        phone,
        house,
        street,
        city,
        state,
        pincode
    };

    for (const [field, value] of Object.entries(requiredFields)) {
        if (!value || !String(value).trim()) {
            return res.status(400).json({
                success: false,
                message: `${field} is required.`
            });
        }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(customerEmail).trim())) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid email address."
        });
    }

    if (!/^\d{6}$/.test(String(pincode).trim())) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid 6-digit pincode."
        });
    }

    const deliveryAddress = [
        house,
        street,
        landmark,
        city,
        state,
        pincode,
        instructions ? `Instructions: ${instructions}` : ""
    ]
        .filter(Boolean)
        .map(value => String(value).trim())
        .join(", ");

    const session = await mongoose.startSession();
    let createdOrder;

    try {
        await session.withTransaction(async () => {
            const cart = await Cart.findOne({
                userId: req.user.id
            }).session(session);

            if (!cart || cart.items.length === 0) {
                throw new Error("Your cart is empty.");
            }

            const orderItems = [];
            let total = 0;

            for (const cartItem of cart.items) {
                const product = await Product.findOne({
                    _id: cartItem.productId,
                    active: { $ne: false }
                }).session(session);

                if (!product) {
                    throw new Error("A product in your cart is no longer available.");
                }

                if (product.stock < cartItem.qty) {
                    throw new Error(
                        `Not enough stock for ${product.name}. Available stock: ${product.stock}.`
                    );
                }

                const updatedProduct = await Product.findOneAndUpdate(
                    {
                        _id: product._id,
                        active: { $ne: false },
                        stock: { $gte: cartItem.qty }
                    },
                    {
                        $inc: { stock: -cartItem.qty }
                    },
                    {
                        new: true,
                        session
                    }
                );

                if (!updatedProduct) {
                    throw new Error(
                        `Stock changed for ${product.name}. Please try again.`
                    );
                }

                const subtotal = product.price * cartItem.qty;
                total += subtotal;

                orderItems.push({
                    productId: product._id,
                    name: product.name,
                    price: product.price,
                    qty: cartItem.qty
                });
            }

            const orders = await Order.create([{
                userId: req.user.id,
                items: orderItems,
                total,
                customerName: String(customerName).trim(),
                customerEmail: String(customerEmail).trim().toLowerCase(),
                phone: String(phone).trim(),
                deliveryAddress,
                status: "Processing"
            }], { session });

            createdOrder = orders[0];

            cart.items = [];
            await cart.save({ session });
        });

        res.status(201).json({
            success: true,
            message: "Order placed successfully.",
            order: createdOrder
        });

    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message || "Unable to place order."
        });

    } finally {
        await session.endSession();
    }
}));


// =====================================================
// 15. GET CUSTOMER ORDERS
// =====================================================

app.get("/api/orders", requireAuth, asyncRoute(async (req, res) => {
    const orders = await Order.find({
        userId: req.user.id
    }).sort({ createdAt: -1 });

    res.json({
        success: true,
        orders
    });
}));


// =====================================================
// 16. ADMIN DASHBOARD SUMMARY
// =====================================================

app.get(
    "/api/admin/summary",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const [
            totalProducts,
            totalCustomers,
            totalOrders,
            pendingOrders,
            revenueResult
        ] = await Promise.all([
            Product.countDocuments(),
            User.countDocuments({ role: "customer" }),
            Order.countDocuments(),
            Order.countDocuments({ status: "Processing" }),
            Order.aggregate([
                { $match: { status: { $ne: "Cancelled" } } },
                {
                    $group: {
                        _id: null,
                        revenue: { $sum: "$total" }
                    }
                }
            ])
        ]);

        res.json({
            success: true,
            summary: {
                totalProducts,
                totalCustomers,
                totalOrders,
                pendingOrders,
                totalRevenue: revenueResult[0]?.revenue || 0
            }
        });
    })
);


// =====================================================
// 17. ADMIN GET ALL PRODUCTS
// =====================================================

app.get(
    "/api/admin/products",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const products = await Product.find()
            .sort({ createdAt: -1 });

        res.json({ success: true, products });
    })
);


// =====================================================
// 18. ADMIN ADD PRODUCT
// =====================================================

app.post(
    "/api/admin/products",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const {
            name,
            description,
            category,
            price,
            stock,
            imageUrl,
            icon,
            active
        } = req.body;

        if (!name || price === undefined) {
            return res.status(400).json({
                success: false,
                message: "Product name and price are required."
            });
        }

        const numericPrice = Number(price);
        const numericStock = Number(stock ?? 0);

        if (
            !Number.isFinite(numericPrice) ||
            numericPrice < 0 ||
            !Number.isInteger(numericStock) ||
            numericStock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid price and stock quantity."
            });
        }

        const product = await Product.create({
            name: String(name).trim(),
            description: description || "",
            category: category || "General",
            price: numericPrice,
            stock: numericStock,
            imageUrl: imageUrl || "",
            icon: icon || "🛍️",
            active: active !== false
        });

        res.status(201).json({
            success: true,
            message: "Product added successfully.",
            product
        });
    })
);


// =====================================================
// 19. ADMIN UPDATE PRODUCT
// =====================================================

app.patch(
    "/api/admin/products/:id",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const { id } = req.params;

        if (!validObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const allowedFields = [
            "name",
            "description",
            "category",
            "price",
            "stock",
            "imageUrl",
            "icon",
            "active"
        ];

        const updates = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        if (updates.price !== undefined) {
            updates.price = Number(updates.price);

            if (!Number.isFinite(updates.price) || updates.price < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product price."
                });
            }
        }

        if (updates.stock !== undefined) {
            updates.stock = Number(updates.stock);

            if (!Number.isInteger(updates.stock) || updates.stock < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid stock quantity."
                });
            }
        }

        const product = await Product.findByIdAndUpdate(
            id,
            updates,
            { new: true, runValidators: true }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        res.json({
            success: true,
            message: "Product updated successfully.",
            product
        });
    })
);


// =====================================================
// 20. ADMIN DELETE PRODUCT
// =====================================================

app.delete(
    "/api/admin/products/:id",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const { id } = req.params;

        if (!validObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const product = await Product.findByIdAndUpdate(
            id,
            { active: false },
            { new: true }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        res.json({
            success: true,
            message: "Product deactivated successfully."
        });
    })
);


// =====================================================
// 21. ADMIN GET ALL ORDERS
// =====================================================

app.get(
    "/api/admin/orders",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const orders = await Order.find()
            .populate("userId", "name identifier")
            .sort({ createdAt: -1 });

        res.json({ success: true, orders });
    })
);


// =====================================================
// 22. ADMIN UPDATE ORDER STATUS
// =====================================================

app.patch(
    "/api/admin/orders/:id/status",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const { id } = req.params;
        const { status } = req.body;

        const validStatuses = [
            "Processing",
            "Shipped",
            "Delivered",
            "Cancelled"
        ];

        if (!validObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status."
            });
        }

        const order = await Order.findById(id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (order.status === "Cancelled" && status !== "Cancelled") {
            return res.status(400).json({
                success: false,
                message: "A cancelled order cannot be reopened."
            });
        }

        if (status === "Cancelled" && order.status !== "Cancelled") {
            const session = await mongoose.startSession();

            try {
                await session.withTransaction(async () => {
                    const currentOrder = await Order.findById(id).session(session);

                    if (!currentOrder) {
                        throw new Error("Order not found.");
                    }

                    if (currentOrder.status === "Cancelled") {
                        return;
                    }

                    for (const item of currentOrder.items) {
                        if (item.productId) {
                            await Product.findByIdAndUpdate(
                                item.productId,
                                { $inc: { stock: item.qty } },
                                { session }
                            );
                        }
                    }

                    currentOrder.status = "Cancelled";
                    await currentOrder.save({ session });

                    order.status = "Cancelled";
                });
            } finally {
                await session.endSession();
            }
        } else {
            order.status = status;
            await order.save();
        }

        res.json({
            success: true,
            message: "Order status updated successfully.",
            order
        });
    })
);


// =====================================================
// 23. ADMIN GET CUSTOMERS
// =====================================================

app.get(
    "/api/admin/customers",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const customers = await User.find({
            role: "customer"
        })
            .select("-passwordHash")
            .sort({ createdAt: -1 });

        res.json({ success: true, customers });
    })
);


// =====================================================
// 24. ADMIN LOGIN HISTORY
// =====================================================

app.get(
    "/api/admin/login-history",
    requireAuth,
    requireAdmin,
    asyncRoute(async (req, res) => {
        const history = await LoginHistory.find()
            .populate("userId", "name identifier role")
            .sort({ createdAt: -1 })
            .limit(200);

        res.json({ success: true, history });
    })
);


// =====================================================
// 25. ERROR HANDLER
// =====================================================

app.use((err, req, res, next) => {
    console.error("API Error:", err);

    if (res.headersSent) {
        return next(err);
    }

    if (err.name === "ValidationError") {
        return res.status(400).json({
            success: false,
            message: err.message
        });
    }

    if (err.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "A record with this information already exists."
        });
    }

    res.status(500).json({
        success: false,
        message: "Internal server error."
    });
});


// =====================================================
// 26. CONNECT MONGODB AND START SERVER
// =====================================================

async function startServer() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from your .env file.");
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing from your .env file.");
        }

        if (
            process.env.MONGO_URI.includes("YOUR_NEW_MONGOD") ||
            process.env.MONGO_URI.includes("<password>")
        ) {
            throw new Error(
                "Replace the placeholder in MONGO_URI with your actual Atlas connection string."
            );
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB connected successfully.");

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`MyShop server running on port ${PORT}`);
            console.log(`API: http://localhost:${PORT}/api/products`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();