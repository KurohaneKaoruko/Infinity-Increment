// Original launch art. Use only the bundled JuliaMono and parametric paths.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const targets = [
  ["toy-media/poster", 1200, 900, "poster", "jpg"],
  ["toy-media/icon", 256, 256, "icon"],
  ["steam/store/header", 920, 430, "wide"],
  ["steam/store/small", 462, 174, "small"],
  ["steam/store/main", 1232, 706, "main"],
  ["steam/store/vertical", 748, 896, "portrait"],
  ["steam/library/capsule", 600, 900, "portrait"],
  ["steam/library/header", 920, 430, "wide"],
  ["steam/library/hero", 3840, 1240, "hero"],
  ["steam/library/logo", 1280, 400, "logo"],
  ["steam/icons/community", 184, 184, "icon", "jpg"],
  ["steam/icons/client", 256, 256, "icon"],
];

function render({ width: w, height: h, kind, scale, ext }) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  const pi = Math.PI, tau = 2 * pi, { sin, cos } = Math;
  const teal = "#69f5c6", honey = "#ffbd58", white = "#efffff";
  const icon = kind === "icon", hero = kind === "hero", small = kind === "small";
  const short = Math.min(w, h);
  let seed = 84621;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const line = (x, y, u, v, color, weight) => {
    c.strokeStyle = color; c.lineWidth = weight; c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
  };
  const disc = (x, y, r, color) => {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
  };
  const glow = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const star = (x, y, r, color) => {
    glow(x, y, 4 * r, color + "48");
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x, y - r);
    c.quadraticCurveTo(x + r * .08, y - r * .08, x + r, y);
    c.quadraticCurveTo(x + r * .08, y + r * .08, x, y + r);
    c.quadraticCurveTo(x - r * .08, y + r * .08, x - r, y);
    c.quadraticCurveTo(x - r * .08, y - r * .08, x, y - r);
    c.fill();
  };
  const text = (value, x, y, size, color) => {
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = size + "px JuliaMono";
    c.fillStyle = color; c.fillText(value, x, y);
  };

  function title(x, y, width) {
    c.save(); c.translate(x, y); c.scale(width / 760, width / 760); c.translate(-380, -103);
    const glyphs = {
      I: "M0 0H72V20H48V96H72V116H0V96H24V20H0Z",
      N: "M0 116V0H23L68 73V0H91V116H68L23 43V116Z",
      F: "M0 0H84L77 21H24V48H68V69H24V116H0Z",
      T: "M0 0H88V21H56V116H32V21H0Z",
      Y: "M0 0H26L49 48L72 0H98L61 72V116H37V72Z",
    };
    const widths = { I: 72, N: 91, F: 84, T: 88, Y: 98 };
    c.save(); c.fillStyle = white;
    for (const letter of "INFINITY") {
      c.fill(new Path2D(glyphs[letter]));
      c.translate(widths[letter] + 13, 0);
    }
    c.restore();
    const size = small ? 82 : 70;
    const label = "// terminal";
    const step = small ? 54 : 49;
    const start = (760 - (label.length - 1) * step) / 2 - 26;
    for (let i = 0; i < label.length; i++) text(label[i], start + i * step, 173, size, i < 2 ? honey : teal);
    c.fillStyle = honey;
    c.fillRect(start + label.length * step - 17, 192, 38, 9);
    c.restore();
  }

  // Gerono's lemniscate with a rotating cross-section. Draw the far crossing first.
  function ribbon(x, y, width, angle) {
    c.save(); c.translate(x, y); c.scale(width / 1000, width / 1000); c.rotate(angle);
    const rx = icon ? 420 : 440, ry = icon ? 171 : 157;
    const point = (t, v = 0) => {
      const dx = rx * cos(t), dy = -2 * ry * cos(2 * t);
      const a = Math.atan2(dy, dx) + pi / 2;
      const twist = 2 * t - .52, radius = 55 * v;
      const offset = radius * (.83 * cos(twist) + .32 * sin(twist) * v);
      return [rx * sin(t) + cos(a) * offset + radius * .38 * sin(twist),
        -ry * sin(2 * t) + sin(a) * offset + radius * .36 * sin(twist)];
    };
    const curve = (start, end, v, color, weight) => {
      c.beginPath();
      const n = Math.max(16, Math.ceil((end - start) * 100));
      for (let i = 0; i <= n; i++) c.lineTo(...point(start + i / n * (end - start), v));
      c.strokeStyle = color; c.lineWidth = weight; c.stroke();
    };
    glow(-290, 0, 420, "#00dbb136"); glow(260, 0, 440, "#46a8ff30");
    if (!icon && !small) {
      for (const sign of [-1, 1]) {
        const cx = sign * 271;
        for (const radius of [184, 210]) {
          c.beginPath(); c.arc(cx, 0, radius, 0, tau); c.strokeStyle = "#9bd9dc3d"; c.lineWidth = 1; c.stroke();
        }
        for (let i = 0; i < 120; i++) {
          const t = tau * i / 120;
          const tick = i % 10 ? 5 : 14;
          line(cx + 210 * cos(t), 210 * sin(t), cx + (210 + tick) * cos(t), (210 + tick) * sin(t), "#9bd9dc73", 1.25);
        }
      }
      line(-590, 0, 590, 0, "#8febe644", 1); line(0, -244, 0, 244, "#8febe644", 1);
      c.setLineDash([2, 7]);
      for (const v of [-1.8, 1.65]) curve(0, tau, v, "#f9c3708c", 1.7);
      c.setLineDash([]);
      for (let i = 0; i < 730; i++) {
        const [u, v] = point(random() * tau, (random() - .5) * 3.5);
        disc(u + 50 * (random() - .5), v + 45 * (random() - .5), random() * 1.4 + .4,
          random() > .8 ? "#f7c375d9" : "#9effdfab");
      }
    }
    const g = c.createLinearGradient(-475, -150, 475, 150);
    for (const [at, color] of [[0,"#fffbd1"],[.11,"#ffc661"],[.26,"#aaffc9"],[.5,"#53efc4"],[.76,"#81eeff"],[.92,"#63a9ff"],[1,"#eafaff"]]) g.addColorStop(at, color);
    for (const [start, end] of [[pi / 2, 1.5 * pi], [-pi / 2, pi / 2]]) {
      // Darken only the intersection, with soft ends rather than a solid bar.
      if (start < 0) {
        const shade = c.createRadialGradient(0, 0, 28, 0, 0, 112);
        shade.addColorStop(0, "#021c26"); shade.addColorStop(1, "#021c2600");
        curve(-.25, .25, 0, shade, icon ? 126 : 76);
      }
      c.globalAlpha = .055;
      curve(start, end, 0, g, 76);
      c.globalAlpha = 1;
      if (icon) {
        curve(start, end, 0, g, 88);
        curve(start, end, -.36, "#ffffff88", 7);
      } else {
        const count = small ? 9 : 29;
        for (let i = 0; i < count; i++) {
          const v = i * 2 / (count - 1) - 1;
          c.globalAlpha = i % 5 === 0 || i === count - 1 ? 1 : .68;
          curve(start, end, v, g, small ? 6.8 : i % 5 ? 1.3 : 2.65);
        }
        c.globalAlpha = 1;
        curve(start, end, 0, white, small ? 5 : 2.6);
      }
    }
    if (!icon && !small) {
      for (const [t, color, r] of [[-1.22, honey, 28], [1.1, white, 19], [2.0, "#99faff", 14], [3.94, honey, 17], [.33, teal, 12]]) {
        const [px, py] = point(t, .24);
        star(px, py, r, color); disc(px, py, r * .19, white);
      }
      // The library hero stays text-free for Steam's movable title layer.
      if (!hero) {
        c.save(); c.translate(-273, 0); c.rotate(-angle); text("ω", 0, -5, 100, "#ffde94"); c.restore();
        c.save(); c.translate(274, 0); c.rotate(-angle); text("Γ₀", 3, 1, 75, "#cffdff"); c.restore();
      }
    } else if (icon) {
      star(-187, -256, 79, honey); star(215, 265, 40, white);
    }
    c.restore();
  }

  if (kind === "logo") title(w / 2, h / 2, w * .965);
  else {
    c.fillStyle = "#06111e"; c.fillRect(0, 0, w, h);
    glow(w * .29, h * .37, short * .86, "#0a626338");
    glow(w * .82, h * .74, short * .83, "#26488844");
    if (!icon) {
      const step = Math.max(short / 17, 18);
      for (let i = 0; i <= w / step; i++) line(i * step, 0, i * step, h, "#8de8fb10", .8);
      for (let j = 0; j <= h / step; j++) line(0, j * step, w, j * step, "#8de8fb10", .8);
      for (let i = 0; i < (small ? 140 : 950); i++) {
        const x = random() * w, y = random() * h;
        if (i % 61 === 0) star(x, y, (.003 + random() * .006) * short, i % 2 ? "#ffe3a7" : "#87eace");
        else disc(x, y, short * (.00035 + .0013 * random()), i % 4 === 0 ? "#fbca8380" : "#9ee5fa69");
      }
    }
    if (icon) ribbon(.5 * w, .50 * h, .95 * w, -.25);
    else if (hero) ribbon(.54 * w, .48 * h, .47 * w, -.16);
    else if (small || kind === "wide") {
      ribbon(.751 * w, .49 * h, .48 * w, -.27);
      title(.27 * w, .5 * h, .445 * w);
    } else {
      const portrait = kind === "portrait";
      const main = kind === "main";
      ribbon(.5 * w, (portrait ? .35 : .338) * h, (main ? .65 : portrait ? .95 : .82) * w, portrait ? -.51 : -.14);
      title(.5 * w, (portrait ? .76 : .785) * h, (main ? .54 : portrait ? .84 : .70) * w);
    }
  }
  const final = document.createElement("canvas"); final.width = w; final.height = h;
  const ctx = final.getContext("2d"); ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, w, h);
  return final.toDataURL(ext === "jpg" ? "image/jpeg" : "image/png", .95).split(",")[1];
}

const check = process.argv.includes("--check");
const toyOnly = process.argv.includes("--toy");
const browser = check ? null : await chromium.launch();
try {
  const page = await browser?.newPage();
  if (page) {
    const font = readFileSync("src/ui/fonts/JuliaMono-Bold.woff2").toString("base64");
    await page.evaluate(async data => {
      const face = new FontFace("JuliaMono", "url(data:font/woff2;base64," + data + ")");
      document.fonts.add(await face.load());
    }, font);
  }
  for (const [name, width, height, kind, ext = "png"] of targets) {
    if (toyOnly && !name.startsWith("toy-")) continue;
    const path = resolve("release", name + "." + ext);
    if (page) {
      mkdirSync(dirname(path), { recursive: true });
      const scale = width >= 2000 ? 1 : width < 500 ? 4 : 2;
      const data = await page.evaluate(render, { width, height, kind, scale, ext });
      writeFileSync(path, Buffer.from(data, "base64"));
    }
    const bytes = readFileSync(path);
    if (ext === "jpg") {
      assert.equal(bytes.readUInt16BE(0), 0xffd8, name);
      const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
      assert.ok(frame > 0, name);
      assert.equal(bytes.readUInt16BE(frame + 5), height, name);
      assert.equal(bytes.readUInt16BE(frame + 7), width, name);
    } else {
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", name);
      assert.equal(bytes.readUInt32BE(16), width, name);
      assert.equal(bytes.readUInt32BE(20), height, name);
      if (kind === "logo") assert.equal(bytes[25], 6, "library logo requires alpha");
    }
    console.log(name, width + "x" + height, bytes.length, "bytes");
  }
} finally {
  await browser?.close();
}
