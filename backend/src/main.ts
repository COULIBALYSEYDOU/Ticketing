import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";

/**
 * Charge plusieurs fichiers .env : une cle vide dans un fichier ne bloque pas
 * une valeur renseignee dans le suivant (evite SMTP_HOST= vide a la racine).
 */
function loadDotenvLayered(paths: string[]) {
  for (const envPath of paths) {
    if (!fs.existsSync(envPath)) {
      continue;
    }
    const parsed = dotenv.parse(fs.readFileSync(envPath));
    for (const key of Object.keys(parsed)) {
      const raw = parsed[key];
      const trimmed = raw?.trim() ?? "";
      const cur = process.env[key];
      const curEmpty = cur === undefined || String(cur).trim() === "";
      if (curEmpty && trimmed !== "") {
        process.env[key] = raw;
      }
    }
  }
}

function findBackendRoot(): string {
  let dir = path.resolve(__dirname);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "nest-cli.json"))) {
      return dir;
    }
    const parent = path.resolve(dir, "..");
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return path.resolve(__dirname, "..", "..");
}

function resolveEnvPaths(): string[] {
  const cwd = process.cwd();
  const backendDir = findBackendRoot();
  const repoRoot = path.resolve(backendDir, "..");
  const fromEntry = [path.join(repoRoot, ".env"), path.join(backendDir, ".env")];

  const inBackend = path.basename(cwd) === "backend" || fs.existsSync(path.join(cwd, "nest-cli.json"));
  const fromCwd = inBackend
    ? [path.resolve(cwd, "..", ".env"), path.resolve(cwd, ".env")]
    : [path.resolve(cwd, ".env"), path.resolve(cwd, "backend", ".env")];

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of [...fromEntry, ...fromCwd]) {
    const abs = path.resolve(p);
    if (!seen.has(abs)) {
      seen.add(abs);
      unique.push(abs);
    }
  }
  // NB : on ne charge JAMAIS .env.example en fallback.
  // Le modele contient des creds factices (ex. mailpit/127.0.0.1) qui masquaient
  // les vraies erreurs de configuration SMTP en production.
  return unique;
}

async function bootstrap() {
  const envPaths = resolveEnvPaths();
  loadDotenvLayered(envPaths);
  if (!process.env.SMTP_HOST?.trim()) {
    console.warn(
      `[env] SMTP_HOST toujours vide apres chargement. Fichiers testes : ${envPaths
        .map((p) => `${p}${fs.existsSync(p) ? " [existe]" : " [absent]"}`)
        .join(" | ")}`
    );
  }

  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.setGlobalPrefix("api");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true
    })
  );

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

bootstrap();
