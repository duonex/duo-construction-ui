import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { restoreTheme } from "./lib/theme";

restoreTheme();

createRoot(document.getElementById("root")!).render(<App />);
