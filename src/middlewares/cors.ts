import type { NextFunction, Request, Response } from "express";

const DEFAULT_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];

const allowedOrigins = (process.env.CORS_ORIGINS ?? DEFAULT_ORIGINS.join(","))
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const cors = (req: Request, res: Response, next: NextFunction): void => {
  const origin = req.headers.origin;

  res.setHeader("Vary", "Origin");

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "600");
  }

  // Preflight-запрос браузера перед основным запросом
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
};
