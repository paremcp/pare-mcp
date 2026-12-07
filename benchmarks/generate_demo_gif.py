#!/usr/bin/env python3
"""Generate a crisp, studio-grade 15-second terminal demo GIF for paremcp.dev / Show HN / README.

Uses real verified numbers from benchmarks/results.json and live api.paremcp.dev Stage 2 runs.
Outputs:
  - docs/demo.gif (960x560, ~15s loop, optimized palette)
  - Optional --preview-sheet PNG showing 4 key frames for visual QA.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WIDTH = 960
HEIGHT = 560

# PareMCP Editorial Developer Utility Palette (matches site/styles.css)
CANVAS_BG = (245, 241, 232)  # #F5F1E8 warm parchment
SHADOW_COLOR = (224, 219, 208)
TERM_BG = (23, 22, 20)  # #171614
HEADER_BG = (32, 30, 27)  # #201E1B
BORDER = (48, 45, 40)  # #302D28
CARD_BG = (30, 28, 25)  # #1E1C19
BOX_BG = (18, 17, 15)  # #12110F
TRACK_BG = (45, 42, 37)  # #2D2A25

INK = (241, 238, 231)  # #F1EEE7
INK_SOFT = (212, 207, 196)  # #D4CFC4
MUTED = (158, 153, 143)  # #9E998F
FAINT = (112, 108, 100)  # #706C64

ACCENT = (224, 90, 43)  # #E05A2B PareMCP terracotta
AMBER = (245, 158, 11)  # #F59E0B
SAVE = (52, 211, 153)  # #34D399 emerald green
SAVE_BRIGHT = (110, 231, 183)  # #6EE7B7
SAVE_PILL_BG = (24, 49, 40)  # #183128
ACCENT_PILL_BG = (52, 30, 22)  # #341E16

TRAFFIC_RED = (255, 95, 86)
TRAFFIC_YELLOW = (255, 189, 46)
TRAFFIC_GREEN = (39, 201, 63)

MONO_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def load_fonts() -> dict[str, ImageFont.FreeTypeFont]:
    return {
        "title": ImageFont.truetype(MONO_REG, 13),
        "badge": ImageFont.truetype(MONO_BOLD, 11),
        "cmd": ImageFont.truetype(MONO_BOLD, 15),
        "body": ImageFont.truetype(MONO_REG, 13),
        "body_bold": ImageFont.truetype(MONO_BOLD, 13),
        "bar_lbl": ImageFont.truetype(MONO_BOLD, 12),
        "bar_val": ImageFont.truetype(MONO_BOLD, 13),
        "metric": ImageFont.truetype(MONO_BOLD, 13),
        "code": ImageFont.truetype(MONO_REG, 12),
        "code_bold": ImageFont.truetype(MONO_BOLD, 12),
        "footer": ImageFont.truetype(MONO_REG, 12),
        "footer_bold": ImageFont.truetype(MONO_BOLD, 12),
    }


def draw_pill(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    bg: tuple[int, int, int],
    fg: tuple[int, int, int],
    pad_x: int = 10,
    pad_y: int = 4,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2 + 2
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg)
    draw.text((x + pad_x, y + pad_y - 1), text, font=font, fill=fg)
    return w


def draw_text_runs(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    runs: list[tuple[str, ImageFont.FreeTypeFont, tuple[int, int, int]]],
) -> int:
    cx = x
    for txt, font, color in runs:
        draw.text((cx, y), txt, font=font, fill=color)
        bbox = draw.textbbox((0, 0), txt, font=font)
        cx += bbox[2] - bbox[0]
    return cx


def render_frame(
    fonts: dict[str, ImageFont.FreeTypeFont],
    *,
    cmd_text: str = "",
    show_cursor_cmd: bool = False,
    show_connected: bool = False,
    show_call: bool = False,
    card_stage: int = 0,  # 0=hidden, 1=raw bar, 2=stage1 animating, 3=stage2 animating, 4=full
    stage1_frac: float = 1.0,  # 1.0 -> 0.097
    stage2_frac: float = 1.0,  # 1.0 -> 0.023
    output_lines: int = 0,  # 0..4
    stats_cmd: str = "",
    show_cursor_stats: bool = False,
    show_stats_out: bool = False,
    show_footer: bool = False,
) -> Image.Image:
    img = Image.new("RGB", (WIDTH, HEIGHT), CANVAS_BG)
    draw = ImageDraw.Draw(img)

    # Subtle outer drop shadow + terminal window
    tx0, ty0, tx1, ty1 = 22, 18, WIDTH - 22, HEIGHT - 18
    draw.rounded_rectangle([tx0 + 3, ty0 + 5, tx1 + 3, ty1 + 5], radius=14, fill=SHADOW_COLOR)
    draw.rounded_rectangle([tx0, ty0, tx1, ty1], radius=14, fill=TERM_BG, outline=BORDER, width=1)

    # Header bar
    hy1 = ty0 + 40
    draw.rounded_rectangle([tx0 + 1, ty0 + 1, tx1 - 1, hy1], radius=13, fill=HEADER_BG)
    draw.rectangle([tx0 + 1, hy1 - 12, tx1 - 1, hy1], fill=HEADER_BG)
    draw.line([(tx0 + 1, hy1), (tx1 - 1, hy1)], fill=BORDER, width=1)

    # Traffic lights
    for i, col in enumerate((TRAFFIC_RED, TRAFFIC_YELLOW, TRAFFIC_GREEN)):
        cx = tx0 + 22 + i * 20
        cy = ty0 + 20
        draw.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=col)

    # Header title
    title = "pare-mcp-proxy v0.1.1 — Claude Code / Cursor"
    tb = draw.textbbox((0, 0), title, font=fonts["title"])
    draw.text(((WIDTH - (tb[2] - tb[0])) // 2, ty0 + 12), title, font=fonts["title"], fill=MUTED)

    # Right header badge
    badge_txt = "ZERO-RETENTION · FAIL-OPEN"
    bb = draw.textbbox((0, 0), badge_txt, font=fonts["badge"])
    bw = (bb[2] - bb[0]) + 18
    draw_pill(draw, tx1 - bw - 14, ty0 + 9, badge_txt, fonts["badge"], SAVE_PILL_BG, SAVE, pad_x=9, pad_y=3)

    left = tx0 + 24
    right = tx1 - 24

    # Line 1: Command prompt
    y = hy1 + 16
    cx = draw_text_runs(
        draw,
        left,
        y,
        [
            ("$ ", fonts["cmd"], ACCENT),
            (cmd_text, fonts["cmd"], INK),
        ],
    )
    if show_cursor_cmd:
        draw.rectangle([cx + 2, y + 1, cx + 10, y + 18], fill=ACCENT)

    # Line 2: Proxy status
    if show_connected:
        y2 = y + 28
        draw_text_runs(
            draw,
            left,
            y2,
            [
                ("✓ ", fonts["body_bold"], SAVE),
                ("Proxy active", fonts["body_bold"], INK),
                ("  ·  upstream credentials stay local  ·  1500ms fail-open", fonts["body"], MUTED),
            ],
        )

    # Line 3: Incoming tool call
    if show_call:
        y3 = y + 54
        draw_text_runs(
            draw,
            left,
            y3,
            [
                ("→ ", fonts["body_bold"], ACCENT),
                ("tools/call ", fonts["body"], MUTED),
                ("github:list_pull_requests", fonts["body_bold"], INK),
                ("  (25 open PRs · 60.4 KB raw JSON)", fonts["body"], MUTED),
            ],
        )

    # Compression Bar Card
    if card_stage >= 1:
        cy0, cy1 = y + 82, y + 224
        draw.rounded_rectangle([left, cy0, right, cy1], radius=10, fill=CARD_BG, outline=BORDER, width=1)

        bar_x = left + 188
        bar_w = 370
        bar_h = 16

        # Row 1: Raw JSON
        r1y = cy0 + 18
        draw.text((left + 16, r1y), "RAW MCP JSON", font=fonts["bar_lbl"], fill=MUTED)
        draw.rounded_rectangle([bar_x, r1y, bar_x + bar_w, r1y + bar_h], radius=4, fill=ACCENT)
        draw_text_runs(
            draw,
            bar_x + bar_w + 16,
            r1y - 1,
            [
                ("17,527", fonts["bar_val"], INK),
                (" tokens", fonts["body"], MUTED),
                ("  60.4 KB", fonts["bar_lbl"], FAINT),
            ],
        )

        # Row 2: Stage 1 deterministic
        if card_stage >= 2:
            r2y = cy0 + 48
            draw.text((left + 16, r2y), "STAGE 1  (prune)", font=fonts["bar_lbl"], fill=INK_SOFT)
            draw.rounded_rectangle([bar_x, r2y, bar_x + bar_w, r2y + bar_h], radius=4, fill=TRACK_BG)
            w1 = max(14, int(bar_w * stage1_frac))
            draw.rounded_rectangle([bar_x, r2y, bar_x + w1, r2y + bar_h], radius=4, fill=SAVE)
            tok1 = int(round(17527 * stage1_frac))
            if stage1_frac <= 0.10:
                tok1 = 1697
            runs2 = [
                (f"{tok1:>6,}", fonts["bar_val"], SAVE),
                (" tokens", fonts["body"], MUTED),
            ]
            if stage1_frac <= 0.10:
                runs2.append(("  90.3% · 13ms", fonts["bar_lbl"], SAVE_BRIGHT))
            draw_text_runs(draw, bar_x + bar_w + 16, r2y - 1, runs2)

        # Row 3: Stage 2 intent cache HIT
        if card_stage >= 3:
            r3y = cy0 + 78
            draw.text((left + 16, r3y), "STAGE 2  (cache)", font=fonts["bar_lbl"], fill=SAVE_BRIGHT)
            draw.rounded_rectangle([bar_x, r3y, bar_x + bar_w, r3y + bar_h], radius=4, fill=TRACK_BG)
            w2 = max(10, int(bar_w * stage2_frac))
            draw.rounded_rectangle([bar_x, r3y, bar_x + w2, r3y + bar_h], radius=4, fill=SAVE_BRIGHT)
            tok2 = int(round(17527 * stage2_frac))
            if stage2_frac <= 0.025:
                tok2 = 408
            runs3 = [
                (f"{tok2:>6,}", fonts["bar_val"], SAVE_BRIGHT),
                (" tokens", fonts["body"], MUTED),
            ]
            if stage2_frac <= 0.025:
                runs3.append(("  97.7% · 18ms", fonts["bar_lbl"], SAVE_BRIGHT))
            draw_text_runs(draw, bar_x + bar_w + 16, r3y - 1, runs3)

        # Bottom summary strip inside card
        if card_stage >= 4:
            div_y = cy0 + 104
            draw.line([(left + 14, div_y), (right - 14, div_y)], fill=BORDER, width=1)
            my = div_y + 10
            pw = draw_pill(draw, left + 16, my - 2, "SAVED $0.0514 ON 1 CALL", fonts["badge"], SAVE_PILL_BG, SAVE_BRIGHT, pad_x=10, pad_y=3)
            draw_text_runs(
                draw,
                left + 16 + pw + 16,
                my,
                [
                    ("Cost to pare: ", fonts["body"], MUTED),
                    ("$0.0002", fonts["body_bold"], INK),
                    ("  ·  ", fonts["body"], FAINT),
                    ("257x ROI", fonts["body_bold"], ACCENT),
                    ("  ·  ", fonts["body"], FAINT),
                    ("100% key facts intact", fonts["body_bold"], SAVE),
                ],
            )

    # Sample Pared Output Box
    if output_lines > 0:
        oy0 = y + 236
        draw.text((left, oy0), "Pared compact payload delivered to LLM context:", font=fonts["code"], fill=MUTED)
        by0, by1 = oy0 + 19, oy0 + 108
        draw.rounded_rectangle([left, by0, right, by1], radius=8, fill=BOX_BG, outline=BORDER, width=1)

        sample_rows = [
            ("[25 items | number,title,state,user.login]", fonts["code_bold"], SAVE),
            ("1 | Optimize stage-1 tabular packing #1 | open   | contributor1", fonts["code"], INK),
            ("2 | Optimize stage-1 tabular packing #2 | open   | contributor2", fonts["code"], INK_SOFT),
            ("3 | Optimize stage-1 tabular packing #3 | closed | contributor3   … (+22 rows)", fonts["code"], MUTED),
        ]
        for idx in range(min(output_lines, len(sample_rows))):
            txt, fnt, col = sample_rows[idx]
            draw.text((left + 14, by0 + 10 + idx * 19), txt, font=fnt, fill=col)

    # Bottom Stats Prompt & 15-server benchmark strip
    if stats_cmd or show_cursor_stats:
        sy = y + 360
        scx = draw_text_runs(
            draw,
            left,
            sy,
            [
                ("$ ", fonts["body_bold"], ACCENT),
                (stats_cmd, fonts["body_bold"], INK),
            ],
        )
        if show_cursor_stats:
            draw.rectangle([scx + 2, sy + 1, scx + 9, sy + 16], fill=ACCENT)

    if show_stats_out:
        sby = y + 386
        draw_text_runs(
            draw,
            left,
            sby,
            [
                ("15-server Stage 1 benchmark:  ", fonts["footer"], MUTED),
                ("Playwright ", fonts["footer"], INK_SOFT),
                ("90.4%", fonts["footer_bold"], SAVE),
                ("  ·  GitHub ", fonts["footer"], INK_SOFT),
                ("90.3%", fonts["footer_bold"], SAVE),
                ("  ·  Confluence ", fonts["footer"], INK_SOFT),
                ("88.2%", fonts["footer_bold"], SAVE),
                ("  ·  Jira ", fonts["footer"], INK_SOFT),
                ("86.8%", fonts["footer_bold"], SAVE),
                ("  ·  Avg ", fonts["footer"], INK_SOFT),
                ("70.8%", fonts["footer_bold"], SAVE_BRIGHT),
            ],
        )

    if show_footer:
        fy = y + 416
        draw.line([(left, fy - 8), (right, fy - 8)], fill=BORDER, width=1)
        pw = draw_pill(draw, left, fy, "paremcp.dev", fonts["badge"], ACCENT_PILL_BG, ACCENT, pad_x=10, pad_y=3)
        draw_text_runs(
            draw,
            left + pw + 14,
            fy + 2,
            [
                ("2,500 free calls/mo · then $0.0002/call · auto-wrap IDEs: ", fonts["footer"], MUTED),
                ("npx -y pare-mcp-proxy init", fonts["footer_bold"], INK),
            ],
        )

    return img


def build_frames(fonts: dict[str, ImageFont.FreeTypeFont]) -> tuple[list[Image.Image], list[int]]:
    frames: list[Image.Image] = []
    durations: list[int] = []  # milliseconds

    def add(img: Image.Image, ms: int) -> None:
        frames.append(img)
        durations.append(ms)

    full_cmd = "npx -y pare-mcp-proxy wrap -- npx -y @modelcontextprotocol/server-github"

    # 0.0s - 0.35s: initial blinking prompt
    add(render_frame(fonts, cmd_text="", show_cursor_cmd=True), 350)

    # 0.35s - 2.35s: typing command (chunked smoothly: ~32 steps x 60ms = 1.92s)
    step = 2
    for i in range(step, len(full_cmd) + step, step):
        part = full_cmd[: min(i, len(full_cmd))]
        add(render_frame(fonts, cmd_text=part, show_cursor_cmd=True), 55)
    add(render_frame(fonts, cmd_text=full_cmd, show_cursor_cmd=False), 260)

    # 2.35s - 3.35s: proxy connected + incoming tool call
    add(render_frame(fonts, cmd_text=full_cmd, show_connected=True), 420)
    add(render_frame(fonts, cmd_text=full_cmd, show_connected=True, show_call=True), 520)

    # 3.35s - 6.50s: compression bars animate smoothly (cubic ease-out)
    add(
        render_frame(fonts, cmd_text=full_cmd, show_connected=True, show_call=True, card_stage=1),
        420,
    )

    # Stage 1 bar shrinks 1.0 -> 0.097 over 12 frames (~840ms)
    s1_steps = 12
    for k in range(1, s1_steps + 1):
        t = k / s1_steps
        ease = 1.0 - (1.0 - t) ** 3
        frac = 1.0 - ease * (1.0 - 0.0968)
        add(
            render_frame(
                fonts,
                cmd_text=full_cmd,
                show_connected=True,
                show_call=True,
                card_stage=2,
                stage1_frac=frac,
            ),
            70,
        )
    add(
        render_frame(
            fonts,
            cmd_text=full_cmd,
            show_connected=True,
            show_call=True,
            card_stage=2,
            stage1_frac=0.0968,
        ),
        350,
    )

    # Stage 2 bar shrinks 1.0 -> 0.0233 over 12 frames (~840ms)
    s2_steps = 12
    for k in range(1, s2_steps + 1):
        t = k / s2_steps
        ease = 1.0 - (1.0 - t) ** 3
        frac = 1.0 - ease * (1.0 - 0.0233)
        add(
            render_frame(
                fonts,
                cmd_text=full_cmd,
                show_connected=True,
                show_call=True,
                card_stage=3,
                stage1_frac=0.0968,
                stage2_frac=frac,
            ),
            70,
        )

    # ROI summary pill appears
    add(
        render_frame(
            fonts,
            cmd_text=full_cmd,
            show_connected=True,
            show_call=True,
            card_stage=4,
            stage1_frac=0.0968,
            stage2_frac=0.0233,
        ),
        650,
    )

    # 6.50s - 8.60s: pared output lines stream in
    for n in (1, 2, 3, 4):
        add(
            render_frame(
                fonts,
                cmd_text=full_cmd,
                show_connected=True,
                show_call=True,
                card_stage=4,
                stage1_frac=0.0968,
                stage2_frac=0.0233,
                output_lines=n,
            ),
            320 if n < 4 else 650,
        )

    # 8.60s - 10.60s: type `$ npx -y pare-mcp-proxy stats`
    stats_full = "npx -y pare-mcp-proxy stats"
    for i in range(3, len(stats_full) + 3, 3):
        add(
            render_frame(
                fonts,
                cmd_text=full_cmd,
                show_connected=True,
                show_call=True,
                card_stage=4,
                stage1_frac=0.0968,
                stage2_frac=0.0233,
                output_lines=4,
                stats_cmd=stats_full[: min(i, len(stats_full))],
                show_cursor_stats=True,
            ),
            65,
        )

    add(
        render_frame(
            fonts,
            cmd_text=full_cmd,
            show_connected=True,
            show_call=True,
            card_stage=4,
            stage1_frac=0.0968,
            stage2_frac=0.0233,
            output_lines=4,
            stats_cmd=stats_full,
            show_stats_out=True,
        ),
        450,
    )

    # 10.60s - 15.0s: Final hero hold frame with paremcp.dev CTA
    final_frame = render_frame(
        fonts,
        cmd_text=full_cmd,
        show_connected=True,
        show_call=True,
        card_stage=4,
        stage1_frac=0.0968,
        stage2_frac=0.0233,
        output_lines=4,
        stats_cmd=stats_full,
        show_stats_out=True,
        show_footer=True,
    )
    add(final_frame, 5700)

    return frames, durations


def save_contact_sheet(frames: list[Image.Image], path: Path) -> None:
    picks = [
        frames[min(18, len(frames) - 1)],
        frames[min(46, len(frames) - 1)],
        frames[min(66, len(frames) - 1)],
        frames[-1],
    ]
    tw, th = WIDTH // 2, HEIGHT // 2
    sheet = Image.new("RGB", (tw * 2 + 12, th * 2 + 12), (200, 195, 185))
    positions = [(4, 4), (tw + 8, 4), (4, th + 8), (tw + 8, th + 8)]
    for im, pos in zip(picks, positions, strict=True):
        sheet.paste(im.resize((tw, th), Image.Resampling.LANCZOS), pos)
    sheet.save(path)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "docs" / "demo.gif",
    )
    parser.add_argument("--preview-sheet", type=Path, default=None)
    parser.add_argument("--final-png", type=Path, default=None)
    args = parser.parse_args()

    fonts = load_fonts()
    frames, durations = build_frames(fonts)

    # Quantize with shared adaptive palette from final frame (contains all UI colors!)
    # for flicker-free crisp typography and tiny file size.
    palette_src = frames[-1].quantize(colors=96, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    quantized = [f.quantize(palette=palette_src, dither=Image.Dither.NONE) for f in frames]

    args.out.parent.mkdir(parents=True, exist_ok=True)
    quantized[0].save(
        args.out,
        save_all=True,
        append_images=quantized[1:],
        duration=durations,
        loop=0,
        optimize=True,
        disposal=1,
    )

    if args.preview_sheet:
        save_contact_sheet(frames, args.preview_sheet)
    if args.final_png:
        frames[-1].save(args.final_png)

    total_s = sum(durations) / 1000.0
    size_kb = args.out.stat().st_size / 1024.0
    print(f"Generated {args.out}: {len(frames)} frames, {total_s:.2f}s total, {size_kb:.1f} KB")


if __name__ == "__main__":
    main()
