import { Desk } from "./desk.js";
onmessage = async e => postMessage(await Desk.covering(e.data));
