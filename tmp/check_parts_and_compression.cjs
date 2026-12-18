const fs = require("fs");

// ANAT_DATA.parts sample
const dataSrc = fs.readFileSync("public/anatomy/data/anatomia.js", "utf8");
const marker = "window.ANAT_DATA = ";
const m = dataSrc.indexOf(marker);
let depth = 0, i = m + marker.length;
let objEnd = -1;
for (; i < dataSrc.length; i++) {
  const ch = dataSrc[i];
  if (ch === "{") depth++;
  else if (ch === "}") { depth--; if (depth === 0) { objEnd = i; break; } }
}
const full = JSON.parse(dataSrc.slice(m + marker.length, objEnd + 1));
console.log("parts count:", full.parts.length);
console.log("parts keys:", full.parts.length ? Object.keys(full.parts[0]) : "none");
console.log("--- sample parts (first 6) ---");
full.parts.slice(0,6).forEach(p => console.log(JSON.stringify(p).slice(0, 600)));
console.log("--- a part with more fields ---");
const withMany = full.parts.find(p => Object.keys(p).length > 8);
console.log(withMany ? JSON.stringify(withMany).slice(0, 1200) : "none found");

// compression analysis per system
const fileOrder = ["esq","mus","ner","dig","car","end","uri","rep","res","teg","lin"];
const sysMap = {};
full.systems.forEach(s => sysMap[s.k] = s);

console.log("\n=== compression per file ===");
fileOrder.forEach(k => {
  const src = fs.readFileSync("public/anatomy/models/" + k + ".js", "utf8");
  const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
  const buf = Buffer.from(b64, "base64");
  const magic = buf.readUInt32LE(0);
  const totalLength = buf.readUInt32LE(buf.readUInt32LE(8) ? 8 : 8);
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  const chunk0Start = 20;
  // JSON chunk
  const jsonText = buf.slice(chunk0Start, chunk0Start + chunk0Len).toString("utf8");
  const json = JSON.parse(jsonText);
  const sys = sysMap[k];
  // detect compression extensions on buffer 1 (the big one) and on all buffers
  const compressions = json.buffers.map((b, idx) => {
    const ext = b.extensions && b.extensions["EXT_meshopt_compression"];
    return { idx, byteLength: b.byteLength, compressed: !!ext };
  });
  // Find the accessor that is POSITION and which bufferView/buffer index it uses
  let posAccessorIdx = null;
  let posBufferIdx = null;
  if (json.accessors) {
    json.accessors.forEach((a, idx) => {
      if (a.type === "VEC3" && a.componentType === 5123 && a.max && a.max.length === 3) {
        // likely POSITION; confirm via bufferView
        const bv = json.bufferViews && json.bufferViews[a.bufferView];
        if (bv) {
          posAccessorIdx = idx;
          posBufferIdx = bv.buffer;
        }
      }
    });
  }
  console.log(k, "sys:", sys ? sys.n : "?", "meshes:", json.meshes.length, "buffers:", JSON.stringify(compressions), "posAccess:", posAccessorIdx, "posBuffer:", posBufferIdx);
});

// count total meshes/nodes/accessors and total position bytes uncompressed-ish
let totalMeshes = 0, totalNodes = 0;
fileOrder.forEach(k => {
  const src = fs.readFileSync("public/anatomy/models/" + k + ".js", "utf8");
  const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
  const buf = Buffer.from(b64, "base64");
  const chunk0Len = buf.readUInt32LE(12);
  const jsonText = buf.slice(20, 20 + chunk0Len).toString("utf8");
  const json = JSON.parse(jsonText);
  totalMeshes += (json.meshes ? json.meshes.length : 0);
  totalNodes += (json.nodes ? json.nodes.length : 0);
});
console.log("\ntotal meshes:", totalMeshes, "total nodes:", totalNodes);
console.log("parts count (should match total nodes?):", full.parts.length);
