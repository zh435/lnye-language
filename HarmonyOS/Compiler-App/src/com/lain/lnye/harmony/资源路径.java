package com.lain.lnye.harmony;

import java.util.ArrayList;
import java.util.Locale;

/**
 * v0.9.6 虚拟预览资源路径纯函数（不依赖 Android framework，可直接用 JVM 单测）。
 *
 * 预览 iframe 以虚拟地址  https://lnye.local/&lt;当前 .lnye 所在目录&gt;/__preview__  打开，
 * 浏览器按原生 HTML 规则解析相对路径（images/a.jpg、../images/a.jpg、./a.jpg），
 * 解析后的请求到达 WebView 拦截器，再用本类把 URL path 映射成「相对项目根」的 rel 去 SAF 读文件。
 * 这样 App 不再自己做路径换算 / 正则替换，路径正确性交给浏览器原生 URL 解析 + 本类的兜底规范化。
 */
public final class 资源路径 {

    public static final String 虚拟主机 = "lnye.local";
    public static final String 预览文档名 = "__preview__";

    private 资源路径() {}

    /**
     * 把虚拟域名下的 URL path 规范化成「相对项目根」的 rel。
     * 去 query/fragment → URL 解码（中文/空格/%20）→ 按 / 分段 → 栈式处理 . 与 ..（根的 .. 不逃逸）。
     * 例：/iOS/../images/a%20b.jpg?v=1 → images/a b.jpg
     */
    public static String 规范化虚拟路径(String path) {
        if (path == null) return "";
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        int h = path.indexOf('#');
        if (h >= 0) path = path.substring(0, h);
        try {
            path = java.net.URLDecoder.decode(path, "UTF-8");
        } catch (Exception ignored) {
            // 解码失败就用原始串，不影响后续分段
        }
        if (path.startsWith("/")) path = path.substring(1);

        ArrayList<String> 栈 = new ArrayList<String>();
        for (String seg : path.split("/")) {
            if (seg.isEmpty() || ".".equals(seg)) continue;
            if ("..".equals(seg)) {
                if (!栈.isEmpty()) 栈.remove(栈.size() - 1);
                continue;
            }
            栈.add(seg);
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 栈.size(); i++) {
            if (i > 0) sb.append('/');
            sb.append(栈.get(i));
        }
        return sb.toString();
    }

    /** 判断规范化后的 rel 是否为预览主文档（最后一段是 __preview__，可带目录前缀，如 iOS/__preview__） */
    public static boolean 是预览文档(String rel) {
        if (rel == null) return false;
        return rel.equals(预览文档名) || rel.endsWith("/" + 预览文档名);
    }

    /** 按扩展名猜 MIME（纯函数），供拦截器返回正确 Content-Type */
    public static String 猜Mime(String rel) {
        String e = "";
        if (rel != null) {
            int slash = Math.max(rel.lastIndexOf('/'), rel.lastIndexOf('\\'));
            String name = slash >= 0 ? rel.substring(slash + 1) : rel;
            int dot = name.lastIndexOf('.');
            if (dot >= 0 && dot < name.length() - 1) {
                e = name.substring(dot + 1).toLowerCase(Locale.US);
            }
        }
        if (e.equals("jpg") || e.equals("jpeg")) return "image/jpeg";
        if (e.equals("png")) return "image/png";
        if (e.equals("gif")) return "image/gif";
        if (e.equals("webp")) return "image/webp";
        if (e.equals("bmp")) return "image/bmp";
        if (e.equals("svg")) return "image/svg+xml";
        if (e.equals("avif")) return "image/avif";
        if (e.equals("heic") || e.equals("heif")) return "image/heic";
        if (e.equals("css")) return "text/css";
        if (e.equals("js") || e.equals("mjs")) return "application/javascript";
        if (e.equals("html") || e.equals("htm")) return "text/html";
        if (e.equals("json")) return "application/json";
        if (e.equals("woff2")) return "font/woff2";
        if (e.equals("woff")) return "font/woff";
        if (e.equals("ttf")) return "font/ttf";
        return "application/octet-stream";
    }
}
