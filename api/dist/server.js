"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const app_1 = __importDefault(require("./app"));
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
app_1.default.listen(PORT, HOST, () => {
    console.log(`🚀 StandVault API running at http://${HOST}:${PORT}`);
    console.log(`📡 Local Network: http://172.20.10.6:${PORT}`);
});
