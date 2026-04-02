require("dotenv").config({ override: true });

const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");

const authRoutes = require("./src/routes/authRoutes");
const interviewRoutes = require("./src/routes/interviewRoutes");
const { connectDatabase } = require("./src/config/database");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use("/api/auth", authRoutes);
app.use("/api/interview", interviewRoutes);

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Internal server error." });
});

async function bootstrap() {
  await connectDatabase();
  app.listen(PORT, () => {
    console.log(`Mock Interview app running at http://localhost:${PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("Server startup failed:", error.message);
  process.exit(1);
});
