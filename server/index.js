import "dotenv/config";
import app from "./app.js";

const port = Number(process.env.PORT) || 3001;
const server = app.listen(port, "0.0.0.0", () => {
  console.info(`Bayotas Tailoring API listening on port ${port}.`);
});

function stopServer() {
  server.close(() => process.exit(0));
}

process.on("SIGINT", stopServer);
process.on("SIGTERM", stopServer);
