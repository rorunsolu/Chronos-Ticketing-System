import express from "express";
import { supabasePool } from "../db.js";
import profileRoutes from "../routes/profileRoutes.js";
import ticketRoutes from "../routes/ticketRoutes.js";
import protectedRoutes from "../routes/protected.js";
import ticketCommentRoutes from "../routes/ticketCommentRoutes.js";
import ticketHistoryRoutes from "../routes/ticketHistoryRoutes.js";
import userRoutes from "../routes/userRoutes.js";

const app = express();
const PORT = 8000;

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello mate");
});

app.get("/test-db", async (req, res) => {
  try {
    const result = await supabasePool.query("SELECT NOW()");
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "DB connection failed" });
  }
});

app.use("/api/profile", profileRoutes);
app.use("/api/protected", protectedRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/tickets", ticketCommentRoutes);
app.use("/api/tickets", ticketHistoryRoutes);
app.use("/api/users", userRoutes);

// Vercel sets VERCEL=1 and calls the exported app itself; locally we listen on 8000
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log("Server is running on http://localhost:" + PORT);
  });
}

export default app;
