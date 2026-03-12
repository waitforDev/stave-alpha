import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");

// Electron 41 V8 API:
//   FunctionCallbackInfo  -> has This(), does NOT have HolderV2()
//   PropertyCallbackInfo  -> has HolderV2(), does NOT have This()
//
// NODE_GETTER macro uses PropertyCallbackInfo, so we only patch
// info.This() calls inside NODE_GETTER blocks to use info.HolderV2().

const filePatches = [
  {
    filePath: path.join(repoRoot, "node_modules/better-sqlite3/src/objects/statement.cpp"),
    patches: [
      {
        // NODE_GETTER(Statement::JS_busy) — PropertyCallbackInfo context
        from: "NODE_GETTER(Statement::JS_busy) {\n\tStatement* stmt = Unwrap<Statement>(info.This());",
        to:   "NODE_GETTER(Statement::JS_busy) {\n\tStatement* stmt = Unwrap<Statement>(info.HolderV2());",
      },
    ],
  },
  {
    filePath: path.join(repoRoot, "node_modules/better-sqlite3/src/objects/database.cpp"),
    patches: [
      {
        // NODE_GETTER(Database::JS_open) — PropertyCallbackInfo context
        from: "NODE_GETTER(Database::JS_open) {\n\tinfo.GetReturnValue().Set(Unwrap<Database>(info.This())->open);",
        to:   "NODE_GETTER(Database::JS_open) {\n\tinfo.GetReturnValue().Set(Unwrap<Database>(info.HolderV2())->open);",
      },
      {
        // NODE_GETTER(Database::JS_inTransaction) — PropertyCallbackInfo context
        from: "NODE_GETTER(Database::JS_inTransaction) {\n\tDatabase* db = Unwrap<Database>(info.This());",
        to:   "NODE_GETTER(Database::JS_inTransaction) {\n\tDatabase* db = Unwrap<Database>(info.HolderV2());",
      },
    ],
  },
];

for (const file of filePatches) {
  let source = readFileSync(file.filePath, "utf8");
  let changed = false;
  for (const patch of file.patches) {
    if (source.includes(patch.to)) {
      continue;
    }
    if (!source.includes(patch.from)) {
      throw new Error(`Patch target not found in ${file.filePath}:\n  ${JSON.stringify(patch.from).slice(0, 80)}`);
    }
    source = source.replace(patch.from, patch.to);
    changed = true;
  }
  if (changed) {
    writeFileSync(file.filePath, source, "utf8");
  }
}
