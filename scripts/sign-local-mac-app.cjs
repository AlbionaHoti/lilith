const { execFileSync } = require("node:child_process");
const { join } = require("node:path");

exports.default = async function signLocalMacApp(context) {
  if (context.electronPlatformName !== "darwin") return;

  const productName =
    context.packager.appInfo.productFilename ||
    context.packager.appInfo.productName ||
    context.packager.appInfo.name;
  const appPath = join(context.appOutDir, `${productName}.app`);

  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {
    stdio: "inherit"
  });
};
