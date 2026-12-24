import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";
import type { server } from "typescript";

let io: Server;

export function intializedSocket(server: HttpServer) {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on("disconnect", (reason) => {
      console.log(`Socket disconnected : ${socket.id}`, reason);
    });
    return io;
  });

  export function getIO(): Server {
    if (!io) {
      throw new Error("Socket.IO has not been initialized");
    }
  }
  return io;
}
