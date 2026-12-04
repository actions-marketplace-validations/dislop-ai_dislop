import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import {
  DislopConfigError,
  getDislopHomeDir,
  isInteractiveHumanTty,
  writeJsonFileSecure,
} from "../kernel/config.mjs";
import {
  DEFAULT_CLOUD_REVIEW_URL,
  validateCloudEndpointUrl,
} from "../runtime/providers/cloud.mjs";

function promptTokenInteractive({ stdin = process.stdin, stderr = process.stderr } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: stdin, output: stderr });
    rl.question(
      "Sign in at https://dislop.com to generate an API key (dslp_*), then paste token here: ",
      (answer) => {
        rl.close();
        resolve(String(answer || "").trim());
      },
    );
  });
}

/**
 * `dislop login [--token <token>] [--endpoint <url>] [--no-verify]`
 */
export async function runLoginCommand(_positionals, flags, io = {}) {
  const {
    env = process.env,
    stdin = process.stdin,
    stdout = process.stdout,
    stderr = process.stderr,
    fetchImpl = globalThis.fetch,
  } = io;

  const homeDir = getDislopHomeDir(env);
  const credentialsPath = path.join(homeDir, "credentials.json");

  let token = flags.token ? String(flags.token).trim() : "";
  if (!token) {
    if (!isInteractiveHumanTty({ stdin, stdout, env })) {
      throw new DislopConfigError(
        "Non-interactive 'dislop login' requires --token <dslp_token>.",
      );
    }
    token = await promptTokenInteractive({ stdin, stderr });
  }

  if (!token) {
    throw new DislopConfigError("No token supplied; login aborted.");
  }

  const endpoint = flags.endpoint || DEFAULT_CLOUD_REVIEW_URL;
  let parsedEndpoint;
  try {
    parsedEndpoint = validateCloudEndpointUrl(endpoint);
  } catch (err) {
    throw new DislopConfigError(err.message);
  }

  const skipVerify =
    Boolean(flags.noVerify || flags["no-verify"]) ||
    ((env.DISLOP_TEST_MODE === "1" ||
      Boolean(env.NODE_TEST_CONTEXT) ||
      Boolean(process.env.NODE_TEST_CONTEXT)) &&
      !io.fetchImpl);
  let verifiedAccount = null;

  if (!skipVerify && typeof fetchImpl === "function") {
    const verifyUrl = `${parsedEndpoint.origin}/api/v1/account/me`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetchImpl(verifyUrl, {
        method: "GET",
        redirect: "error",
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (resp.status === 401 || resp.status === 403) {
        throw new DislopConfigError(
          `Official Cloud rejected this token (HTTP ${resp.status}). Existing credentials were not modified.`,
        );
      }
      if (!resp.ok) {
        throw new DislopConfigError(
          `Could not verify token at ${verifyUrl} (HTTP ${resp.status}). Retry later or pass --no-verify to save offline.`,
        );
      }
      const data = await resp.json().catch(() => ({}));
      verifiedAccount = data?.account || null;
    } catch (err) {
      if (err instanceof DislopConfigError) throw err;
      throw new DislopConfigError(
        `Could not reach ${verifyUrl} to verify token (${err?.message || "network error"}). Pass --no-verify to save offline.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  writeJsonFileSecure(
    credentialsPath,
    {
      accessToken: token,
      endpoint: parsedEndpoint.toString(),
      savedAt: new Date().toISOString(),
    },
    { mode: 0o600 },
  );

  if (verifiedAccount) {
    const plan = verifiedAccount.plan || "free";
    const rem = verifiedAccount.totalRemaining ?? verifiedAccount.monthlyRemaining ?? "?";
    stdout.write(
      `Verified and saved Official Cloud credentials to ${credentialsPath} (plan: ${plan}, remaining: ${rem} credits)\n`,
    );
  } else {
    stdout.write(`Saved Official Cloud credentials to ${credentialsPath}\n`);
  }
  return 0;
}

/**
 * `dislop logout`
 */
export async function runLogoutCommand(_positionals, _flags, io = {}) {
  const { env = process.env, stdout = process.stdout } = io;
  const credentialsPath = path.join(getDislopHomeDir(env), "credentials.json");

  if (fs.existsSync(credentialsPath)) {
    fs.unlinkSync(credentialsPath);
    stdout.write(`Removed credentials at ${credentialsPath}\n`);
  } else {
    stdout.write("No active Official Cloud credentials found.\n");
  }
  return 0;
}
