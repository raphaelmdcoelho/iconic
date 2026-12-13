import { hydrateRoot } from "react-dom/client";
import { App, type PreviewIcon } from "./app.tsx";
import "./styles.css";

// The build embeds the Library in the page, so the site needs no server and no fetch.
const icons: PreviewIcon[] = JSON.parse(document.getElementById("iconic-library")!.textContent!);
hydrateRoot(document.getElementById("root")!, <App icons={icons} />);
