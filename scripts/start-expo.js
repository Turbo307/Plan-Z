const { spawnSync } = require("node:child_process");
const path = require("node:path");

const [apiUrl, ...expoArgs] = process.argv.slice(2);

if (!apiUrl) {
  console.error("Usa npm run start:local o npm run start:remoto.");
  process.exit(1);
}

const expoPackagePath = require.resolve("expo/package.json");
const expoCli = path.resolve(
  path.dirname(expoPackagePath),
  require(expoPackagePath).bin.expo,
);

console.log(`Backend: ${apiUrl}`);

const result = spawnSync(process.execPath, [expoCli, "start", ...expoArgs], {
  stdio: "inherit",
  env: { ...process.env, EXPO_PUBLIC_API_URL: apiUrl },
});

if (result.error) {
  console.error("No se pudo iniciar Expo:", result.error.message);
}

process.exit(result.status ?? 1);
