const fs = require("fs");

function loadBinaryModel(name) {
  const src = fs.readFileSync("public/anatomy/models/" + name + ".js", "utf8");
  const b64 = src.slice(src.indexOf("='") + 2, src.lastIndexOf("'"));
  return Buffer.from(b64, "base64");
}

function parseGltfJsonChunk(buf) {
  // glTF header: magic(4) + version(4) + length(4) = 12
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLength = buf.readUInt32LE(8);
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  const chunk0Start = 20;
  if (chunk0Type !== 0x4E4F534A) throw new Error("expected JSON chunk type");
  const chunk0Buf = buf.slice(chunk0Start, chunk0Start + chunk0Len);
  // JSON may be UTF-8; try to decode even if mixed? It should be pure JSON.
  const text = chunk0Buf.toString("utf8");
  const json = JSON.parse(text);
  return { magic, version, totalLength, json, binChunk: chunk0Type === 0x004E4902 ? buf.slice(chunk0Start + chunk0Len, totalLength) : null };
}

const name = "end";
const buf = loadBinaryModel(name);
const { magic, version, json, binChunk } = parseGltfJsonChunk(buf);
console.log(name, "magic:", magic.toString(16), "version:", version);
console.log("json keys:", Object.keys(json));
console.log("meshes:", json.meshes ? json.meshes.length : 0);
console.log("nodes:", json.nodes ? json.nodes.length : 0);
console.log("accessors:", json.accessors ? json.accessors.length : 0);
console.log("buffers:", json.buffers ? json.buffers.length : 0);
console.log("skins:", json.skins ? json.skins.length : 0);
console.log("joints:", (json.skins || []).reduce((a,s)=>a+(s.joints?s.joints.length:0),0));
console.log("extensionsUsed:", json.extensionsUsed);
console.log("scene:", json.scene, "scenes:", json.scenes ? json.scenes.length : 0);

if (json.meshes && json.meshes.length) {
  console.log("\n--- first mesh ---");
  console.log(JSON.stringify(json.meshes[0], null, 1).slice(0, 1600));
}
if (json.nodes && json.nodes.length) {
  console.log("\n--- first 3 nodes ---");
  console.log(JSON.stringify(json.nodes.slice(0,3), null, 1).slice(0, 1200));
}
if (json.accessors && json.accessors.length) {
  console.log("\n--- first 2 accessors ---");
  console.log(JSON.stringify(json.accessors.slice(0,2), null, 1).slice(0, 1000));
}
if (json.buffers && json.buffers.length) {
  console.log("\n--- buffers ---");
  console.log(JSON.stringify(json.buffers, null, 1).slice(0, 800));
}

// part count by file order
const fileOrder = ["esq","mus","ner","dig","car","end","uri","rep","res","teg","lin"];
console.log("\nExpected mesh counts by file (from models):");
fileOrder.forEach(k => {
  try {
    const b = loadBinaryModel(k);
    const { json: j } = parseGltfJsonChunk(b);
    const nMeshes = j.meshes ? j.meshes.length : 0;
    const nNodes = j.nodes ? j.nodes.length : 0;
    const nAccessors = j.accessors ? j.accessors.length : 0;
    console.log(k, "meshes:", nMeshes, "nodes:", nNodes, "accessors:", nAccessors);
  } catch (e) {
    console.log(k, "ERROR", e.message);
  }
});
