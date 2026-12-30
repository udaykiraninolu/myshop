
import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";

dotenv.config();

const rl = createInterface({
    input: process.stdin,
    output: process.stdout
});

const userSchema = new mongoose.Schema({
    name: String,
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
    phone: String
}, { timestamps: true });

const User = mongoose.model("User", userSchema);

async function resetAdminPassword() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from .env");
        }

        const identifier = (
            await rl.question("Enter admin email: ")
        ).trim().toLowerCase();

        const newPassword = await rl.question(
            "Enter your new admin password: "
        );

        if (!identifier || newPassword.length < 8) {
            throw new Error(
                "Email is required and password must be at least 8 characters."
            );
        }

        await mongoose.connect(process.env.MONGO_URI);

        const admin = await User.findOne({ identifier })
            .select("+passwordHash");

        if (!admin) {
            throw new Error(
                "Admin account not found. Check the email and database."
            );
        }

        admin.passwordHash = await bcrypt.hash(newPassword, 12);
        admin.role = "admin";

        await admin.save();

        console.log("Admin password reset successfully!");
        console.log("Admin email:", admin.identifier);
        console.log("Admin role:", admin.role);

    } catch (error) {
        console.error("Password reset failed:", error.message);
    } finally {
        await mongoose.disconnect();
        rl.close();
    }
}

resetAdminPassword();
