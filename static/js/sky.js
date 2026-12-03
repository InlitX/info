import { mountSky, SKY_HEIGHT, stillSky } from "./sky/index.js";

const box = document.querySelector(".sky");
const canvas = box && box.querySelector("canvas");
const still = box && box.querySelector(".skyStill");

if (box && canvas && still) {
	const assets = "./static/ascii-sky/";
	const { background, imageRendering, opacity } = stillSky("dark", assets);
	still.style.background = background;
	still.style.imageRendering = imageRendering;
	still.style.setProperty("--still-opacity", String(opacity));

	box.style.height = SKY_HEIGHT + "px";
	const sky = mountSky(canvas, { theme: "dark", assets });
	sky.ready.catch(() => box.remove());
}
