import express from "express";
import { cors } from "./middlewares/cors.ts";
import { rootRouter } from "./router/index.ts";

const PORT = 5000;
const app = express();

app.use(cors);
app.use(express.json());

app.get("/ping", (_req, res) => {
  res.send("pong");
});

app.use("/api", rootRouter);

app.listen(PORT, () => console.log("server started on PORT:", PORT));
