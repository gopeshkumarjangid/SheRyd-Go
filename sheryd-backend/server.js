import cors from "cors";
import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.js";
import dashboardRoutes from "./routes/dashboard.js";

const app = express();

// CORS ko flexible rakhein taaki frontend bina block hue connect ho sake
app.use(cors({
  origin: process.env.CLIENT_URL || "*",
  credentials: true
}));

app.use(express.json());

// MongoDB connection (Vercel serverless ke liye safe tarika)
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection failed:", err.message));

app.get("/", (req, res) => res.json({ ok: true, message: "SheRyd Go API is running" }));

app.use("/api/auth", authRoutes);
app.use("/api", dashboardRoutes);

// Error handler
app.use((err, req, res, next) => {
  if (err.name === "MulterError") {
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image is too large. Max size is 5 MB." : err.message;
    return res.status(400).json({ message });
  }
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Server error" });
});

// Local computer par chalane ke liye
if (!process.env.VERCEL) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`API running on http://localhost:${port}`));
}

// Vercel ke liye zaroori export
export default app;
