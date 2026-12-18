const fs = require("fs");

// 1) ANAT_DATA
const dataSrc = fs.readFileSync("public/anatomy/data/anatomia.js", "utf8");
const marker = "window.ANAT_DATA = ";
const m = dataSrc.indexOf(marker);
const bodyStart = m + marker.length; // starts at '{'
// find the matching top-level '}' followed by ';' — the object is a single JSON literal
let depth = 0, i = bodyStart;
let objEnd = -1;
for (; i < dataSrc.length; i++) {
  const ch = dataSrc[i];
  if (ch === "{") depth++;
  else if (ch === "}") { depth--; if (depth === 0) { objEnd = i; break; } }
}
const full = JSON.parse(dataSrc.slice(bodyStart, objEnd + 1));
console.log("ANAT_DATA keys:", Object.keys(full));
console.log("systems:", full.systems.length);
console.log("concepts:", full.concepts ? full.concepts.length : 0);
console.log("other arrays:", Object.keys(full).filter(k => k !== "systems" && k !== "concepts").map(k => k + "=" + (Array.isArray(full[k]) ? full[k].length : "obj")).join(", "));

const bySys = {};
if (full.concepts) full.concepts.forEach(x => { bySys[x.s] = (bySys[x.s] || 0) + 1; });
console.log("by system:", Object.keys(bySys).sort().map(k => k + ":" + bySys[k]).join(", "));
const withF = full.concepts ? full.concepts.filter(x => x.f && x.f.length) : [];
console.log("concepts with f:", withF.length);
if (withF.length) console.log("sample f:", JSON.stringify(withF[0].f).slice(0, 1200));

// 2) end model decode
const modelSrc = fs.readFileSync("public/anatomy/models/end.js", "utf8");
const b64 = modelSrc.slice(modelSrc.indexOf("='") + 2, modelSrc.lastIndexOf("'"));
const buf = Buffer.from(b64, "base64");
console.log("end buf len:", buf.length);
try {
  const u = buf.toString("utf8");
  const o = JSON.parse(u);
  console.log("model keys:", Object.keys(o));
  console.log("version:", o.version, "generator:", o.generator);
  console.log("buffers:", o.buffers.length, "accessors:", o.accessors.length, "meshes:", o.meshes.length, "nodes:", o.nodes ? o.nodes.length : 0);
  console.log("extensionsUsed:", o.extensionsUsed);
  console.log("first accessor:", JSON.stringify(o.accessors[0]));
  console.log("first mesh:", JSON.stringify(o.meshes[0]).slice(0, 1200));
} catch (e) {
  console.log("utf8 parse fail:", e.message);
  console.log("head hex:", buf.slice(0, 64).toString("hex"));
}
