import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

let io;

export function initSockets(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || "http://localhost:5173", credentials: true }
  });
  io.use(async (socket, next) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie || "";
      const cookies = Object.fromEntries(cookieHeader.split(";").map((part) => {
        const [key, ...value] = part.trim().split("=");
        return [key, decodeURIComponent(value.join("="))];
      }).filter(([key]) => key));
      const token = cookies.cafe_rasa_access;
      if (!token) return next(new Error("Authentication required"));
      const claims = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      const user = await User.findById(claims.sub).select("role isActive mfaEnabled refreshTokenVersion");
      if (!user || user.isActive === false || claims.tokenVersion !== (user.refreshTokenVersion || 0) || (user.role === "admin" && !user.mfaEnabled)) {
        return next(new Error("Authentication required"));
      }
      socket.data.userId = user.id;
      socket.join(`user:${user.id}`);
      if (user.role === "admin") socket.join("admins");
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });
  return io;
}

export function emitSocket(event, payload) {
  if (io) io.emit(event, payload);
}

export function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

export function emitToAdmins(event, payload) {
  if (io) io.to("admins").emit(event, payload);
}
