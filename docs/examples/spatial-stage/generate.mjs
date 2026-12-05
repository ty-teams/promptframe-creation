import parallax from "./parallax.mjs";
import cashFlow from "./cash-flow.mjs";

const examples = new Map([["parallax", parallax], ["cash-flow", cashFlow]]);
const spec = examples.get(process.argv[2]);
if (!spec) {
  process.stderr.write("Usage: node generate.mjs parallax|cash-flow\n");
  process.exitCode = 1;
} else {
  process.stdout.write(JSON.stringify(spec, null, 2) + "\n");
}
