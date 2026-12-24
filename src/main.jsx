import ReactDOM from "react-dom/client"
import App from "./App.jsx"
import "./app.css"
import { arrive } from "./store/alerts.js"
arrive()
ReactDOM.createRoot(document.getElementById("root")).render(<App />)
