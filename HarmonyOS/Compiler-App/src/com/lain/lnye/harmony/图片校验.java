package com.lain.lnye.harmony;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * 纯 Java 图片字节校验：魔数识别 + 坏图判定 + 文件名清洗。
 * 不依赖 Android framework，可在后台 JVM 直接编译运行单元测试。
 * v0.9.4：把“云占位 / 截断 / HEIC / 网页错误页 / 损坏文件”在写进项目之前就识别出来。
 */
public final class 图片校验 {

    private 图片校验() {}

    public static final class 结果 {
        public boolean ok;
        public String 类型 = "unknown";
        public int 宽;
        public int 高;
        public String 原因 = "";
        public String 建议 = "";
        public String 头hex = "";
    }

    /** 取前 n 字节的十六进制（大写、空格分隔），用于报错时一眼看出文件到底是什么 */
    public static String 头hex(byte[] b, int n) {
        if (b == null) return "";
        int len = Math.min(n, b.length);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < len; i++) {
            if (i > 0) sb.append(' ');
            sb.append(String.format("%02X", b[i] & 0xFF));
        }
        return sb.toString();
    }

    /** 按文件头魔数识别真实类型（不看扩展名，防止“WebP/文本改个 .png 后缀”） */
    public static String 识别类型(byte[] b) {
        if (b == null || b.length < 12) return "unknown";
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if ((b[0] & 0xFF) == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return "png";
        // JPEG: FF D8 FF
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "jpeg";
        // GIF: GIF87a / GIF89a
        if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') return "gif";
        // BMP: BM
        if (b[0] == 'B' && b[1] == 'M') return "bmp";
        // WEBP: RIFF????WEBP
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "webp";
        // HEIC/HEIF: 偏移 4..7 为 ftyp，8..11 为品牌
        if (b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') {
            String brand = new String(b, 8, Math.min(4, b.length - 8), StandardCharsets.US_ASCII);
            if (brand.equals("heic") || brand.equals("heix") || brand.equals("hevc") || brand.equals("hevx")
                    || brand.equals("mif1") || brand.equals("msf1") || brand.equals("heis") || brand.equals("hevs")
                    || brand.equals("avif") || brand.equals("avis")) {
                return "heic";
            }
            return "ftyp-other";
        }
        // HTML / XML 错误页
        String head = new String(b, 0, Math.min(64, b.length), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
        if (head.contains("<html") || head.contains("<!doctype") || head.contains("<xml")
                || head.contains("<body") || head.contains("<head")) {
            return "html";
        }
        // 纯文本（前 256 字节里可打印字符/空白占比极高）
        int probe = Math.min(b.length, 256);
        int printable = 0;
        for (int i = 0; i < probe; i++) {
            int v = b[i] & 0xFF;
            if (v == 9 || v == 10 || v == 13 || (v >= 32 && v < 127)) printable++;
        }
        if (printable > probe * 0.9) return "text";
        return "unknown";
    }

    /**
     * 判定字节是否为可用图片。
     *
     * @param raw         实际读到的全部字节
     * @param 声明大小    OpenableColumns.SIZE，未知传 -1
     * @param ext         扩展名（不含点、小写），可空
     * @param 可解码      Android BitmapFactory 能否解码（由框架层传入；纯 JVM 测试可显式传参覆盖分支）
     */
    public static 结果 判定(byte[] raw, long 声明大小, String ext, boolean 可解码) {
        结果 r = new 结果();
        r.头hex = 头hex(raw, 16);
        int n = raw == null ? 0 : raw.length;

        if (n == 0) {
            r.原因 = "文件为空（0 字节）";
            r.建议 = "请重新选择一张完整的图片";
            return r;
        }
        // 小于 1KB 基本就是云占位 / 缩略图 / 下载残片（真实图片哪怕 1 像素也通常更大）
        if (n < 1024) {
            r.类型 = 识别类型(raw);
            r.原因 = "文件只有 " + n + " 字节（识别为" + 类型中文名(r.类型)
                    + "），不是一张完整图片，通常是相册云占位/缩略图（原图没下载到手机）或下载中断";
            r.建议 = "在相册里点开这张图、等它加载/下载完成后再选；或先把完整图片放进项目文件夹，用「从项目文件夹选」";
            return r;
        }

        String t = 识别类型(raw);
        r.类型 = t;

        if ("heic".equals(t)) {
            r.原因 = "这是 HEIC/HEIF 格式（苹果或部分华为机型默认格式），当前解码器可能不支持";
            r.建议 = "在相册/文件管理里把它另存为 JPG 或 PNG 后再选";
            return r;
        }
        if ("html".equals(t) || "text".equals(t)) {
            r.原因 = "文件内容其实是网页/文本（识别为" + 类型中文名(t) + "），不是图片，可能下载到了错误页或云占位";
            r.建议 = "请在相册里重新下载原图，或换一张本地图片";
            return r;
        }
        if ("unknown".equals(t) || "ftyp-other".equals(t)) {
            r.原因 = "文件头不是任何已知图片格式（" + n + " 字节，文件头：" + r.头hex + "），可能已损坏或被截断";
            r.建议 = "请重新选择/下载这张图，或换成 JPG/PNG 格式";
            return r;
        }
        // 魔数是图片，但系统解码失败 → 数据截断/损坏
        if (!可解码) {
            r.原因 = "文件头是 " + 类型中文名(t) + "，但系统无法解码（数据可能被截断或损坏）";
            r.建议 = "请重新下载/选择这张图，或换一张";
            return r;
        }
        // 声明大小明显大于实际读到的 → 云文件未下完 / 流被截断
        if (声明大小 > 0 && n < 声明大小 * 0.95) {
            r.原因 = "读取不完整：实际 " + n + " 字节，源声明 " + 声明大小
                    + " 字节（少 " + (声明大小 - n) + " 字节），可能是云文件未下载完或传输中断";
            r.建议 = "请在相册里等原图下载完成后再选，或换本地图片";
            return r;
        }
        r.ok = true;
        return r;
    }

    public static String 类型中文名(String t) {
        if (t == null) return "未知";
        switch (t) {
            case "png": return "PNG";
            case "jpeg": return "JPEG";
            case "gif": return "GIF";
            case "webp": return "WebP";
            case "bmp": return "BMP";
            case "heic": return "HEIC";
            case "html": return "网页";
            case "text": return "文本";
            default: return "未知格式";
        }
    }

    /** 清洗源显示名作为项目内文件名：去路径/非法字符/控制符、限长；为空则用可读时间戳；补扩展名 */
    public static String 清洗文件名(String 原名, String ext) {
        String base = 原名 == null ? "" : 原名.trim();
        int slash = Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\'));
        if (slash >= 0) base = base.substring(slash + 1);
        int dot = base.lastIndexOf('.');
        if (dot > 0) base = base.substring(0, dot);
        base = base.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").trim();
        while (base.startsWith(".") || base.endsWith(".")) base = base.replaceAll("^\\.+|\\.+$", "");
        if (base.length() > 40) base = base.substring(0, 40).trim();
        if (base.isEmpty()) {
            base = "img_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US)
                    .format(new java.util.Date());
        }
        if (ext == null || ext.isEmpty()) ext = "jpg";
        ext = ext.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        if (ext.isEmpty()) ext = "jpg";
        return base + "." + ext;
    }

    public static String 主文件名(String 文件名) {
        if (文件名 == null) return "img";
        int dot = 文件名.lastIndexOf('.');
        return dot > 0 ? 文件名.substring(0, dot) : 文件名;
    }

    /** 是否为图片扩展名（含常见位图与 HEIC/SVG），用于保存路径防串写 */
    public static boolean 是图片扩展名(String ext) {
        if (ext == null) return false;
        switch (ext.toLowerCase(Locale.ROOT)) {
            case "png": case "jpg": case "jpeg": case "gif": case "webp":
            case "bmp": case "svg": case "avif": case "heic": case "heif":
                return true;
            default:
                return false;
        }
    }

    /** 字节是否为可直接写入项目的位图（魔数识别为 png/jpeg/gif/webp/bmp） */
    public static boolean 是位图字节(byte[] b) {
        String t = 识别类型(b);
        return "png".equals(t) || "jpeg".equals(t) || "gif".equals(t)
                || "webp".equals(t) || "bmp".equals(t);
    }
}
