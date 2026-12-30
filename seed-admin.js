import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";

dotenv.config();

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  identifier: {
    type: String,
    required: true,
    unique: true
  },
  passwordHash: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ["customer", "admin"],
    default: "customer"
  },
  phone: String
}, {
  timestamps: true
});

const User = mongoose.models.User ||
  mongoose.model("User", userSchema);

async function createAdmin() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from .env");
    }

    const name = process.env.ADMIN_NAME;
    const identifier = process.env.ADMIN_IDENTIFIER?.toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!name || !identifier || !password) {
      throw new Error("Admin details are missing from .env");
    }

    if (password.length < 12) {
      throw new Error("Admin password must be at least 12 characters");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const passwordHash = await bcrypt.hash(password, 12);

    await User.findOneAndUpdate(
      { identifier },
      {
        $set: {
          name,
          identifier,
          passwordHash,
          role: "admin"
        }
      },
      {
        upsert: true,
        new: true,
        runValidators: true
      }
    );

    console.log("Admin account created or updated successfully.");
    console.log("Admin login:", identifier);

  } catch (error) {
    console.error("Admin setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();