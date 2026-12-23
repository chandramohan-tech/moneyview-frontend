const fs = require("fs");
const path = require("path");

function collectionAgentRewritePlugin() {
  return {
    name: "crednexa-collection-agent-route",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || "").split("?")[0];
        if (cleanUrl === "/collection-agent/dashboard" || cleanUrl === "/collection-agent/dashboard/") {
          req.url = "/agent-dashboard.html";
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || "").split("?")[0];
        if (cleanUrl === "/collection-agent/dashboard" || cleanUrl === "/collection-agent/dashboard/") {
          req.url = "/agent-dashboard.html";
        }
        next();
      });
    }
  };
}

module.exports = {
  plugins: [collectionAgentRewritePlugin()],
  server: {
    port: 5173
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        login: path.resolve(__dirname, "login.html"),
        register: path.resolve(__dirname, "register.html"),
        otp: path.resolve(__dirname, "otp.html"),
        forgotPassword: path.resolve(__dirname, "forgot-password.html"),
        borrowerDashboard: path.resolve(__dirname, "borrower-dashboard.html"),
        lenderDashboard: path.resolve(__dirname, "lender-dashboard.html"),
        adminDashboard: path.resolve(__dirname, "admin-dashboard.html"),
        agentDashboard: path.resolve(__dirname, "agent-dashboard.html"),
        collectionAgentDashboard: path.resolve(__dirname, "collection-agent/dashboard/index.html")
      }
    }
  }
};
