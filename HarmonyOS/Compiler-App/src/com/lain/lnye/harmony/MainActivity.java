package com.lain.lnye.harmony;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * LNYE 编译器 · 安卓外壳（v0.5）
 * 1. WebView 加载 assets/editor.html
 * 2. 接入 SAF（系统文件夹授权）：选文件夹当项目，持久授权，多项目切换
 * 3. 通过 LNYEBridge 暴露：项目列表 / 列目录 / 读 / 写 / 新建 / 删除 / 重命名
 * 4. 修复 <input type="file"> 在 WebView 里弹不出选择器的问题
 */
public class MainActivity extends Activity {

    private WebView 网页;
    private SharedPreferences 偏好;

    private static final String PREF名 = "lnye_projects";
    private static final String KEY列表 = "list";
    private static final int 请求_选文件夹 = 1001;
    private static final int 请求_选文件 = 1002;
    private static final int 请求_选图片 = 1003;          // v0.9.5：MediaStore 系统相册（主入口，解码重编码）
    private static final int 请求_选文件管理器 = 1004;   // v0.9.5：SAF 文件管理器（一级级浏览，兜底）
    private static final int 请求_新建项目 = 1005;       // v1.0.14：先选一个存放位置，再在里面新建独立项目文件夹
    private static final int 请求_内联选图 = 1006;       // v1.0.17：文件管理选图 → 直接压缩成 data URI 返回，不存任何副本
    private String 待新建项目名 = null;                    // v1.0.14

    private ValueCallback<Uri[]> 文件回调;

    // 相册选图上下文：选完后复制到该项目的该目录（相对项目根）
    private String 待选图片treeUri = null;
    private String 待选图片目录 = "images";

    // v1.0.17：文件管理选图 → 内联 data URI（不写项目、不存相册，引用同一份数据内嵌进代码）
    private volatile String 内联图片缓存 = "";
    private int 待选图最大边 = 1280;
    private int 待选图质量 = 85;

    // v0.9.6 原生资源拦截器：当前项目 treeUri（拦截器读 SAF 文件用）+ 待返回的预览 HTML
    // volatile：JS 桥线程写、WebView 拦截器线程读，保证跨线程可见
    private volatile String 当前项目treeUri = null;
    private volatile String 当前项目根rel = "";   // v1.0.16：子文件夹项目（rootRel），拦截器读文件时补前缀
    private volatile String 预览HTML = null;

    @Override
    protected void onCreate(Bundle 状态) {
        super.onCreate(状态);

        偏好 = getSharedPreferences(PREF名, MODE_PRIVATE);

        网页 = new WebView(this);
        网页.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings 设置 = 网页.getSettings();
        设置.setJavaScriptEnabled(true);
        设置.setDomStorageEnabled(true);
        设置.setAllowFileAccess(true);
        设置.setAllowContentAccess(true);
        设置.setUseWideViewPort(true);
        设置.setLoadWithOverviewMode(true);
        设置.setBuiltInZoomControls(false);
        设置.setTextZoom(100);
        设置.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        // v0.9.6：原生资源拦截器。预览 iframe 以虚拟项目域名打开，浏览器按原生规则解析
        // 相对路径/../网络URL；这里只把虚拟域名下的请求映射到 SAF 项目文件，其余一律放行。
        网页.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri u = request.getUrl();
                    if (u == null) return null;
                    String scheme = u.getScheme();
                    String host = u.getHost();
                    // 只拦截虚拟项目域名；真实 http(s) 网络图、file:///android_asset 编辑器自身资源、data/blob 全部交给 WebView
                    if (!"https".equalsIgnoreCase(scheme) || !资源路径.虚拟主机.equalsIgnoreCase(host)) return null;

                    String rel = 资源路径.规范化虚拟路径(u.getPath());
                    // v1.0.16：子文件夹项目（rootRel）时，浏览器给的是"项目根相对路径"，映射到 SAF 树要补 rootRel
                    String 物理rel = rel;
                    String rootRel = 当前项目根rel;
                    if (rootRel != null && !rootRel.trim().isEmpty()) {
                        String root = rootRel.trim().replaceAll("^/+|/+$", "");
                        if (!rel.equals(root) && !rel.startsWith(root + "/")) 物理rel = root + "/" + rel;
                    }
                    // ① 预览主文档：最后一段是 __preview__（可带当前文件所在子目录前缀，如 iOS/__preview__）
                    if (资源路径.是预览文档(rel)) {
                        String html = 预览HTML;
                        if (html == null) {
                            html = "<!doctype html><html><head><meta charset='utf-8'></head>"
                                    + "<body style='font-family:sans-serif;padding:32px;color:#475569'>"
                                    + "预览还没准备好，请先点「编译预览」。</body></html>";
                        }
                        return new WebResourceResponse("text/html", "UTF-8",
                                new ByteArrayInputStream(html.getBytes("UTF-8")));
                    }

                    // ② 项目内文件（图片 / css / js 等）：虚拟 path 已被浏览器规范化成项目根相对路径
                    String treeUriStr = 当前项目treeUri;
                    if (treeUriStr == null || treeUriStr.isEmpty()) {
                        return 拦截404("还没有打开项目文件夹，无法读取 " + rel);
                    }
                    Uri treeUri = Uri.parse(treeUriStr);
                    Uri docUri = 定位文件Uri(treeUri, 物理rel);
                    if (docUri == null) {
                        return 拦截404("项目里找不到文件：" + 物理rel + "（请确认图片已放进当前项目，路径大小写/中文/空格要一致）");
                    }
                    byte[] raw = 读文档字节(docUri);
                    if (raw == null || raw.length == 0) {
                        return 拦截404("文件为空或读不到：" + 物理rel);
                    }
                    String mime = 资源路径.猜Mime(物理rel);
                    return new WebResourceResponse(mime, null, new ByteArrayInputStream(raw));
                } catch (Exception e) {
                    return 拦截404("资源拦截异常：" + e.getClass().getSimpleName() + ":" + e.getMessage());
                }
            }
        });
        网页.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (文件回调 != null) {
                    文件回调.onReceiveValue(null);
                }
                文件回调 = callback;
                Intent intent = params.createIntent();
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivityForResult(intent, 请求_选文件);
                } catch (Exception e) {
                    文件回调 = null;
                    return false;
                }
                return true;
            }
        });

        // 暴露给网页的原生文件桥（方法名用英文，避免个别 WebView 对中文方法名反射不稳）
        网页.addJavascriptInterface(new 文件桥(), "LNYEBridge");

        网页.setBackgroundColor(0xFFF4F6FA);
        setContentView(网页);
        网页.loadUrl("file:///android_asset/editor.html");
    }

    /* ===================== 项目持久化 ===================== */

    private JSONArray 读项目数组() {
        String s = 偏好.getString(KEY列表, "[]");
        try {
            return new JSONArray(s);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private void 存项目数组(JSONArray arr) {
        偏好.edit().putString(KEY列表, arr.toString()).apply();
    }

    /** v1.0.13：取 SAF 树 URI 对应的真实文件夹标识（如 primary:Documents/项目A），用于识别同一文件夹被重复添加 */
    private String 树文件夹标识(String uri) {
        try {
            return android.provider.DocumentsContract.getTreeDocumentId(Uri.parse(uri));
        } catch (Exception e) {
            return uri;
        }
    }

    /** v1.0.14：返回 "OK"=新增/已更新；"SAME:项目名"=同一个文件夹已存在；
     *  "NESTED:项目名"=新文件夹在已有项目文件夹里面（拒绝添加，否则父项目里能看到/删到它的文件）；
     *  "PARENT:项目名"=新文件夹包含已有项目（拒绝添加）。 */
    private String 加入项目(String uri, String 名称) {
        JSONArray arr = 读项目数组();
        boolean 已存在 = false;
        String 新标识 = 树文件夹标识(uri);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            String 旧uri = o.optString("uri");
            if (uri.equals(旧uri)) {
                try { o.put("name", 名称); } catch (Exception ignored) {}
                已存在 = true;
                break;
            }
            String 旧标识 = 树文件夹标识(旧uri);
            // 同一个手机文件夹（换了个写法/重复选中）：不能当成第二个项目，否则两个项目共用同一批文件，删一个另一个也没
            if (新标识 != null && 新标识.equals(旧标识)) {
                return "SAME:" + o.optString("name");
            }
            // 新项目在旧项目的文件夹里面（嵌套）：拒绝，否则旧项目的文件列表里能看到并删掉新项目的文件
            if (新标识 != null && 新标识.startsWith(旧标识 + "/")) {
                return "NESTED:" + o.optString("name");
            }
            // 反过来：新文件夹包含已有项目
            if (旧标识 != null && 旧标识.startsWith(新标识 + "/")) {
                return "PARENT:" + o.optString("name");
            }
        }
        if (!已存在) {
            JSONObject o = new JSONObject();
            try {
                o.put("uri", uri);
                o.put("name", 名称);
                arr.put(o);
            } catch (Exception ignored) {}
        }
        存项目数组(arr);
        return "OK";
    }

    /** v1.0.14：在用户选定的存放位置里新建一个独立文件夹当项目，返回新项目 tree uri（失败返回 null） */
    private String 在位置里新建项目文件夹(Uri 位置treeUri, String 名称) {
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            try { getContentResolver().takePersistableUriPermission(位置treeUri, flags); } catch (Exception ignored) {}
            String 位置doc = android.provider.DocumentsContract.getTreeDocumentId(位置treeUri);
            Uri 位置docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(位置treeUri, 位置doc);
            // 已存在同名文件夹：如果它本身已经是某个项目 → 返回 SAME 提示；否则直接复用
            Uri 新uri = null;
            String 已存在id = 找子目录Id(位置treeUri, 位置doc, 名称);
            if (已存在id != null) {
                新uri = android.provider.DocumentsContract.buildTreeDocumentUri(位置treeUri.getAuthority(), 已存在id);
            } else {
                Uri 新建 = android.provider.DocumentsContract.createDocument(
                        getContentResolver(), 位置docUri,
                        android.provider.DocumentsContract.Document.MIME_TYPE_DIR, 名称);
                if (新建 == null) return null;
                String 新id = android.provider.DocumentsContract.getDocumentId(新建);
                if (新id == null) return null;
                新uri = android.provider.DocumentsContract.buildTreeDocumentUri(位置treeUri.getAuthority(), 新id);
            }
            if (新uri == null) return null;
            try { getContentResolver().takePersistableUriPermission(新uri, flags); } catch (Exception ignored) {}
            String 加入 = 加入项目(新uri.toString(), 名称);
            if ("OK".equals(加入)) return 新uri.toString();
            if (加入 != null && 加入.startsWith("SAME:")) return 新uri.toString(); // 同名同位置的项目已存在，直接切过去
            return "ERR:" + 加入;
        } catch (Exception e) {
            return null;
        }
    }

    /** v1.0.14：新建项目完成后通知前端切到新项目 */
    private void 通知前端新建项目完成(final String uri) {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    网页.evaluateJavascript(
                            "window.LNYE项目回调&&window.LNYE项目回调.onProjectCreated&&window.LNYE项目回调.onProjectCreated("
                                    + JSONObject.quote(uri) + ");",
                            null);
                }
            }
        });
    }

    private String 取文件夹名(Uri treeUri) {
        try {
            String docId = android.provider.DocumentsContract.getTreeDocumentId(treeUri);
            Uri rootUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            Cursor c = getContentResolver().query(rootUri,
                    new String[]{android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null, null, null);
            if (c != null) {
                if (c.moveToFirst()) {
                    String n = c.getString(0);
                    c.close();
                    if (n != null && !n.trim().isEmpty()) return n.trim();
                } else {
                    c.close();
                }
            }
            int idx = Math.max(docId.lastIndexOf(':'), docId.lastIndexOf('/'));
            return idx >= 0 ? docId.substring(idx + 1) : docId;
        } catch (Exception e) {
            return "未命名项目";
        }
    }

    private void 通知前端项目变化() {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    网页.evaluateJavascript(
                            "window.LNYE项目回调&&window.LNYE项目回调.onProjectsChanged&&window.LNYE项目回调.onProjectsChanged();",
                            null);
                }
            }
        });
    }

    private void 通知前端错误(final String 信息) {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    String js = "window.LNYE项目回调&&window.LNYE项目回调.onError&&window.LNYE项目回调.onError("
                            + JSONObject.quote(信息) + ");";
                    网页.evaluateJavascript(js, null);
                }
            }
        });
    }

    /* ===================== SAF 回调 ===================== */

    @Override
    protected void onActivityResult(int 请求码, int 结果码, Intent data) {
        super.onActivityResult(请求码, 结果码, data);

        if (请求码 == 请求_选文件) {
            if (文件回调 != null) {
                Uri[] 结果 = null;
                if (结果码 == RESULT_OK && data != null && data.getData() != null) {
                    结果 = new Uri[]{data.getData()};
                }
                文件回调.onReceiveValue(结果);
                文件回调 = null;
            }
            return;
        }

        if (请求码 == 请求_选文件夹) {
            if (结果码 == RESULT_OK && data != null && data.getData() != null) {
                Uri treeUri = data.getData();
                try {
                    int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    getContentResolver().takePersistableUriPermission(treeUri, flags);
                } catch (Exception ignored) {}
                String 名称 = 取文件夹名(treeUri);
                String 添加结果 = 加入项目(treeUri.toString(), 名称);
                if (添加结果 != null && 添加结果.startsWith("SAME:")) {
                    通知前端错误("这个文件夹已经是项目「" + 添加结果.substring(5) + "」了，同一个文件夹不能建成第二个项目（两个项目会共用同一批文件、删一个另一个也没）。要独立的新项目请点「＋ 新建项目」，会自动帮你建一个独立的空文件夹");
                } else if (添加结果 != null && 添加结果.startsWith("NESTED:")) {
                    通知前端错误("不能添加：「" + 名称 + "」在项目「" + 添加结果.substring(7) + "」的文件夹里面，会跟它共用文件（删一边另一边也没）。要独立的新项目请点「＋ 新建项目」自动建一个独立文件夹");
                } else if (添加结果 != null && 添加结果.startsWith("PARENT:")) {
                    通知前端错误("不能添加：「" + 名称 + "」包含已有项目「" + 添加结果.substring(7) + "」，两个项目会共用同一批文件。请换一个独立的文件夹，或点「＋ 新建项目」");
                } else {
                    通知前端项目变化();
                }
            }
            return;
        }

        if (请求码 == 请求_新建项目) {
            final String 项目名 = 待新建项目名;
            待新建项目名 = null;
            if (结果码 != RESULT_OK || data == null || data.getData() == null || 项目名 == null || 项目名.trim().isEmpty()) return;
            final Uri 位置 = data.getData();
            final String 结果 = 在位置里新建项目文件夹(位置, 项目名.trim());
            if (结果 == null) {
                通知前端错误("新建项目失败：系统不允许在这个位置创建文件夹，换一个位置（如「内部存储」或「文档」）再试");
            } else if (结果.startsWith("ERR:")) {
                通知前端错误("新建项目失败：" + 结果.substring(4));
            } else {
                通知前端项目变化();
                通知前端新建项目完成(结果);
            }
            return;
        }

        if (请求码 == 请求_内联选图) {
            if (结果码 == RESULT_OK && data != null && data.getData() != null) {
                final Uri src = data.getData();
                final int 最大边 = 待选图最大边;
                final int 质量 = 待选图质量;
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            long 声明大小 = 取源大小(src);
                            byte[] raw = 读取源图片字节(src, 声明大小);
                            if (raw == null || raw.length == 0) {
                                throw new Exception("读不到图片内容（系统返回空）。请换一张本地图片，或在文件管理里确认这个文件能正常打开");
                            }
                            String 源名 = 取显示名(src);
                            String 源ext = 取扩展名(源名);
                            boolean 可解码 = 图片可解码字节(raw);
                            图片校验.结果 判定 = 图片校验.判定(raw, 声明大小, 源ext, 可解码);
                            if (!判定.ok) {
                                throw new Exception(判定.原因 + "；" + 判定.建议
                                        + "（实际读到 " + raw.length + " 字节，文件头：" + 判定.头hex + "）");
                            }
                            byte[] jpeg = 解码重编码Jpeg(raw, 最大边, 质量);
                            if (jpeg == null || jpeg.length == 0) {
                                throw new Exception("图片能识别但解码失败（可能是 HEIC/HEIF 格式）。请在文件管理里把它另存为 JPG/PNG 后再选");
                            }
                            String b64 = Base64.encodeToString(jpeg, Base64.NO_WRAP);
                            内联图片缓存 = "data:image/jpeg;base64," + b64;
                            通知前端内联图片成功(jpeg.length);
                        } catch (Exception e) {
                            内联图片缓存 = "";
                            通知前端选图失败(String.valueOf(e.getMessage()));
                        }
                    }
                }).start();
            }
            return;
        }

        if (请求码 == 请求_选图片 || 请求码 == 请求_选文件管理器) {
            if (结果码 == RESULT_OK && data != null && data.getData() != null
                    && 待选图片treeUri != null) {
                Uri src = data.getData();
                String treeUriStr = 待选图片treeUri;
                String dirRel = 待选图片目录 == null ? "images" : 待选图片目录;
                待选图片treeUri = null;
                try {
                    Uri treeUri = Uri.parse(treeUriStr);
                    // v0.9.5：无论相册还是文件管理器，都走“读字节→校验→解码→重编码标准 JPEG→写入”，
                    // 彻底消除云占位 / HEIC / WebP / 扩展名与内容不符 / 源文件名带空格括号(1) 等问题
                    String rel = 解码重编码写入项目(src, treeUri, dirRel, 待选图最大边, 待选图质量);
                    通知前端选图成功(rel);
                } catch (Exception e) {
                    // 失败时附带项目根目录现有内容，方便一眼看出是不是同名文件占用 / 目录不对
                    String 诊断 = "";
                    try {
                        Uri treeUri = Uri.parse(treeUriStr);
                        String rootId = android.provider.DocumentsContract.getTreeDocumentId(treeUri);
                        诊断 = "；项目根现有：[" + 列目录文件名(treeUri, rootId) + "]";
                    } catch (Exception ignored) {}
                    通知前端选图失败(String.valueOf(e.getMessage()) + 诊断);
                }
            } else {
                待选图片treeUri = null;
            }
            return;
        }
    }

    /* ===================== DocumentsContract 辅助 ===================== */

    private String 父路径(String rel) {
        if (rel == null) return "";
        int i = rel.lastIndexOf('/');
        return i < 0 ? "" : rel.substring(0, i);
    }

    private String 末段(String rel) {
        if (rel == null) return "";
        int i = rel.lastIndexOf('/');
        return i < 0 ? rel : rel.substring(i + 1);
    }

    /** 按相对路径逐级找目录，找不到返回 null（不创建） */
    private String 定位目录Id(Uri treeUri, String relPath) throws Exception {
        String rootId = android.provider.DocumentsContract.getTreeDocumentId(treeUri);
        if (relPath == null || relPath.trim().isEmpty()) return rootId;
        String parentId = rootId;
        for (String part : relPath.split("/")) {
            part = part.trim();
            if (part.isEmpty()) continue;
            String found = 找子文档Id(treeUri, parentId, part);
            if (found == null) return null;
            parentId = found;
        }
        return parentId;
    }

    /** 按相对路径逐级找目录，缺失的目录自动创建，返回最终目录 docId。
     *  只认目录（MIME_TYPE_DIR）；若某一级同名的是文件，明确报错，避免把文件当目录导致
     *  「Parent document isn't a directory」。 */
    private String 确保目录(Uri treeUri, String relPath) throws Exception {
        String rootId = android.provider.DocumentsContract.getTreeDocumentId(treeUri);
        if (relPath == null || relPath.trim().isEmpty()) return rootId;
        String parentId = rootId;
        for (String part : relPath.split("/")) {
            part = part.trim();
            if (part.isEmpty()) continue;
            String dirId = 找子目录Id(treeUri, parentId, part);
            if (dirId == null) {
                // 同名存在但不是目录 → 给出能看懂的错误，而不是继续在文件下建目录
                String 占用 = 找子文档Id(treeUri, parentId, part);
                if (占用 != null) {
                    throw new Exception("「" + part + "」已存在但它是文件、不是文件夹，无法在里面建图片目录；请在文件管理里把它改名或删除后重试");
                }
                Uri parentUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
                Uri newDir = android.provider.DocumentsContract.createDocument(
                        getContentResolver(), parentUri,
                        android.provider.DocumentsContract.Document.MIME_TYPE_DIR, part);
                if (newDir == null) throw new Exception("创建文件夹失败：" + part);
                dirId = android.provider.DocumentsContract.getDocumentId(newDir);
            }
            parentId = dirId;
        }
        return parentId;
    }

    /** 只在目录里找「文件夹」（MIME 为 directory），同名文件不会被当成目录 */
    private String 找子目录Id(Uri treeUri, String parentDocId, String name) throws Exception {
        Uri childrenUri = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor c = getContentResolver().query(childrenUri,
                new String[]{android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE},
                android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME + "=?",
                new String[]{name}, null);
        String id = null;
        if (c != null) {
            while (c.moveToNext()) {
                String mime = c.getString(2);
                if (android.provider.DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    id = c.getString(0);
                    break;
                }
            }
            c.close();
        }
        return id;
    }

    private String 找子文档Id(Uri treeUri, String parentDocId, String name) throws Exception {
        Uri childrenUri = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor c = getContentResolver().query(childrenUri,
                new String[]{android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME + "=?",
                new String[]{name}, null);
        String id = null;
        if (c != null) {
            if (c.moveToFirst()) id = c.getString(0);
            c.close();
        }
        return id;
    }

    /** 忽略大小写在目录里找文件（解决 .JPG/.jpg、大小写不一致） */
    private String 找子文档Id忽略大小写(Uri treeUri, String parentDocId, String name) throws Exception {
        Uri childrenUri = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor c = getContentResolver().query(childrenUri,
                new String[]{android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                null, null, null);
        String id = null;
        if (c != null) {
            while (c.moveToNext()) {
                String dn = c.getString(1);
                if (dn != null && dn.equalsIgnoreCase(name)) { id = c.getString(0); break; }
            }
            c.close();
        }
        return id;
    }

    /** 列出目录里前 20 个文件名，用于失败时诊断「文件夹里到底有什么」 */
    private String 列目录文件名(Uri treeUri, String parentDocId) throws Exception {
        StringBuilder sb = new StringBuilder();
        Uri childrenUri = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor c = getContentResolver().query(childrenUri,
                new String[]{android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                null, null, null);
        int n = 0;
        if (c != null) {
            while (c.moveToNext() && n < 20) {
                if (n > 0) sb.append(", ");
                String dn = c.getString(0);
                sb.append(dn == null ? "?" : dn);
                n++;
            }
            c.close();
        }
        if (n == 0) sb.append("(空文件夹)");
        else if (n >= 20) sb.append(" 等");
        return sb.toString();
    }

    private String 读全部(InputStream is) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
        return new String(bos.toByteArray(), "UTF-8");
    }

    private JSONObject 成功() {
        JSONObject o = new JSONObject();
        try { o.put("ok", true); } catch (Exception ignored) {}
        return o;
    }

    private JSONObject 失败(String 信息) {
        JSONObject o = new JSONObject();
        try { o.put("ok", false).put("error", 信息 == null ? "未知错误" : 信息); } catch (Exception ignored) {}
        return o;
    }

    /* ===================== 暴露给 JS 的桥 ===================== */

    private class 文件桥 {

        @JavascriptInterface
        public String listProjects() {
            return 读项目数组().toString();
        }

        /** v1.0.14：新建独立项目。前端先弹框输入名称，再调这里打开"选存放位置"选择器，选完在该位置下创建同名文件夹并加入项目 */
        @JavascriptInterface
        public void 新建项目(String 名称) {
            final String 名 = 名称 == null ? "" : 名称.trim();
            if (名.isEmpty()) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        try {
                            // 用字面量（API 26 常量，避免老 android.jar 编译缺符号）
                            intent.putExtra("android.provider.extra.INITIAL_URI",
                                    Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADocuments"));
                        } catch (Exception ignored2) {}
                        待新建项目名 = 名;
                        startActivityForResult(intent, 请求_新建项目);
                    } catch (Exception e) {
                        待新建项目名 = null;
                        通知前端错误("打不开系统文件夹选择器：" + e.getMessage());
                    }
                }
            });
        }

        @JavascriptInterface
        public void pickFolder() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(intent, 请求_选文件夹);
                    } catch (Exception e) {
                        通知前端错误("打不开系统文件夹选择器：" + e.getMessage());
                    }
                }
            });
        }

        @JavascriptInterface
        public void removeProject(String treeUri, String rootRel) {
            String rr = rootRel == null ? "" : rootRel.trim().replaceAll("^/+|/+$", "");
            JSONArray arr = 读项目数组();
            JSONArray 新 = new JSONArray();
            boolean 同树还有 = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                boolean 是这条 = treeUri.equals(o.optString("uri"))
                        && rr.equals(o.optString("rootRel", ""));
                if (是这条) continue; // 只删这一条项目记录
                新.put(o);
                if (treeUri.equals(o.optString("uri"))) 同树还有 = true;
            }
            // 同一授权树还被其它子文件夹项目使用时，不能释放整棵树的权限
            if (!同树还有) {
                try {
                    getContentResolver().releasePersistableUriPermission(Uri.parse(treeUri),
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } catch (Exception ignored) {}
            }
            存项目数组(新);
            通知前端项目变化();
        }

        @JavascriptInterface
        public String listTree(String treeUriStr, String relPath) {
            JSONObject r = new JSONObject();
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentDocId = 定位目录Id(treeUri, relPath);
                if (parentDocId == null) return 失败("文件夹不存在").toString();

                Uri childrenUri = android.provider.DocumentsContract
                        .buildChildDocumentsUriUsingTree(treeUri, parentDocId);
                Cursor c = getContentResolver().query(childrenUri,
                        new String[]{
                                android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                                android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                                android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE,
                                android.provider.DocumentsContract.Document.COLUMN_SIZE,
                                android.provider.DocumentsContract.Document.COLUMN_LAST_MODIFIED
                        }, null, null,
                        android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME + " ASC");

                JSONArray items = new JSONArray();
                if (c != null) {
                    while (c.moveToNext()) {
                        String name = c.getString(1);
                        String mime = c.getString(2);
                        long size = c.isNull(3) ? 0 : c.getLong(3);
                        long mtime = c.isNull(4) ? 0 : c.getLong(4);
                        boolean dir = android.provider.DocumentsContract.Document.MIME_TYPE_DIR.equals(mime);
                        JSONObject it = new JSONObject();
                        it.put("name", name);
                        it.put("dir", dir);
                        it.put("size", size);
                        it.put("mtime", mtime);
                        items.put(it);
                    }
                    c.close();
                }
                r.put("ok", true);
                r.put("items", items);
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
            return r.toString();
        }

        @JavascriptInterface
        public String readFile(String treeUriStr, String relPath) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 定位目录Id(treeUri, 父路径(relPath));
                if (parentId == null) return 失败("所在文件夹不存在").toString();
                String docId = 找子文档Id(treeUri, parentId, 末段(relPath));
                if (docId == null) return 失败("文件不存在").toString();
                Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                InputStream is = getContentResolver().openInputStream(docUri);
                String content = "";
                if (is != null) {
                    try { content = 读全部(is); } finally { try { is.close(); } catch (Exception ignored) {} }
                }
                JSONObject r = 成功();
                r.put("content", content);
                return r.toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        /** v1.0.15：按扩展名给 MIME。.lnye 用 octet-stream，避免华为/部分厂商文件选择器把 iOS.lnye 自动补成 iOS.lnye.txt */
        private String 代码Mime(String fileName) {
            String n = fileName == null ? "" : fileName.toLowerCase();
            if (n.endsWith(".lnye")) return "application/octet-stream";
            if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
            if (n.endsWith(".css")) return "text/css";
            if (n.endsWith(".js")) return "text/javascript";
            if (n.endsWith(".json")) return "application/json";
            if (n.endsWith(".xml")) return "text/xml";
            if (n.endsWith(".md") || n.endsWith(".markdown")) return "text/markdown";
            if (n.endsWith(".svg")) return "image/svg+xml";
            if (n.endsWith(".txt") || n.endsWith(".csv") || n.endsWith(".ini") || n.endsWith(".conf")) return "text/plain";
            return "application/octet-stream";
        }

        private String 查文档显示名(Uri docUri) {
            Cursor c = null;
            try {
                c = getContentResolver().query(docUri,
                        new String[]{android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                        null, null, null);
                if (c != null && c.moveToFirst()) return c.getString(0);
            } catch (Exception ignored) {
            } finally {
                if (c != null) c.close();
            }
            return null;
        }

        @JavascriptInterface
        public String writeFile(String treeUriStr, String relPath, String content) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 确保目录(treeUri, 父路径(relPath));
                Uri parentUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
                String fileName = 末段(relPath);
                // v0.9.5 硬防护：代码/文本绝不允许写进图片扩展名文件（根治“一张 .png 里装着 .lnye 源代码”的路径串写）
                String 目标ext = 取扩展名(fileName);
                if (图片校验.是图片扩展名(目标ext)) {
                    byte[] 待写 = content == null ? new byte[0] : content.getBytes("UTF-8");
                    if (!图片校验.是位图字节(待写)) {
                        return 失败("已拦截一次错误保存：目标文件「" + fileName + "」是图片，但要写入的内容是文本/代码（文件头 "
                                + 图片校验.头hex(待写, 16) + "）。保存路径串到了图片文件，本次未写入；请重新打开对应的 .lnye 代码文件再保存。").toString();
                    }
                }
                String existingId = 找子文档Id(treeUri, parentId, fileName);
                String 实际名 = fileName;
                // v1.0.15：兼容旧版被系统自动补成 .lnye.txt 的文件——找到就复用并尝试改回 .lnye，避免同名两份
                if (existingId == null && fileName.toLowerCase().endsWith(".lnye")) {
                    String 旧名 = fileName + ".txt";
                    String 旧id = 找子文档Id(treeUri, parentId, 旧名);
                    if (旧id != null) {
                        existingId = 旧id;
                        try {
                            Uri 旧uri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, 旧id);
                            Uri 改名 = android.provider.DocumentsContract.renameDocument(getContentResolver(), 旧uri, fileName);
                            if (改名 != null) {
                                existingId = android.provider.DocumentsContract.getDocumentId(改名);
                                实际名 = fileName;
                            } else {
                                实际名 = 旧名;
                            }
                        } catch (Exception ignored) {
                            实际名 = 旧名;
                        }
                    }
                }
                Uri docUri;
                if (existingId != null) {
                    docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, existingId);
                } else {
                    Uri created = android.provider.DocumentsContract.createDocument(
                            getContentResolver(), parentUri, 代码Mime(fileName), fileName);
                    if (created == null) return 失败("创建文件失败").toString();
                    docUri = created;
                    String 回读名 = 查文档显示名(docUri);
                    if (回读名 != null && !回读名.isEmpty()) 实际名 = 回读名;
                }
                OutputStream os = getContentResolver().openOutputStream(docUri, "wt");
                if (os == null) return 失败("无法写入文件").toString();
                try {
                    os.write(content.getBytes("UTF-8"));
                    os.flush();
                } finally {
                    try { os.close(); } catch (Exception ignored) {}
                }
                JSONObject r = 成功();
                try { r.put("实际名", 实际名); } catch (Exception ignored) {}
                return r.toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        @JavascriptInterface
        public String writeFileBase64(String treeUriStr, String relPath, String base64, String mime) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 确保目录(treeUri, 父路径(relPath));
                Uri parentUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
                String fileName = 末段(relPath);
                byte[] 数据 = android.util.Base64.decode(base64 == null ? "" : base64, android.util.Base64.DEFAULT);
                String existingId = 找子文档Id(treeUri, parentId, fileName);
                Uri docUri;
                if (existingId != null) {
                    docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, existingId);
                } else {
                    String 类型 = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
                    Uri created = android.provider.DocumentsContract.createDocument(
                            getContentResolver(), parentUri, 类型, fileName);
                    if (created == null) return 失败("创建文件失败").toString();
                    docUri = created;
                }
                OutputStream os = getContentResolver().openOutputStream(docUri, "wt");
                if (os == null) return 失败("无法写入文件").toString();
                try {
                    os.write(数据);
                    os.flush();
                } finally {
                    try { os.close(); } catch (Exception ignored) {}
                }
                JSONObject r = 成功();
                r.put("bytes", 数据.length);
                return r.toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        @JavascriptInterface
        public String createFolder(String treeUriStr, String relPath) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 确保目录(treeUri, 父路径(relPath));
                Uri parentUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
                Uri created = android.provider.DocumentsContract.createDocument(
                        getContentResolver(), parentUri,
                        android.provider.DocumentsContract.Document.MIME_TYPE_DIR, 末段(relPath));
                if (created == null) return 失败("创建失败（可能已存在同名文件夹）").toString();
                return 成功().toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        @JavascriptInterface
        public String delete(String treeUriStr, String relPath) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 定位目录Id(treeUri, 父路径(relPath));
                if (parentId == null) return 失败("路径不存在").toString();
                String docId = 找子文档Id(treeUri, parentId, 末段(relPath));
                if (docId == null) return 失败("目标不存在").toString();
                Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                boolean ok = android.provider.DocumentsContract.deleteDocument(getContentResolver(), docUri);
                return ok ? 成功().toString() : 失败("系统拒绝删除").toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        @JavascriptInterface
        public String rename(String treeUriStr, String relPath, String newName) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 定位目录Id(treeUri, 父路径(relPath));
                if (parentId == null) return 失败("路径不存在").toString();
                String docId = 找子文档Id(treeUri, parentId, 末段(relPath));
                if (docId == null) return 失败("目标不存在").toString();
                Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                Uri renamed = android.provider.DocumentsContract.renameDocument(getContentResolver(), docUri, newName);
                return renamed != null ? 成功().toString() : 失败("重命名失败（可能重名）").toString();
            } catch (Exception e) {
                return 失败(String.valueOf(e.getMessage())).toString();
            }
        }

        /* ===================== 图片：读本地 / 选相册 / 下网络 ===================== */

        /** 读项目里的图片，缩放压缩后返回 data URI（同步，供预览内联） */
        @JavascriptInterface
        public String readImageBase64(String treeUriStr, String relPath, int maxEdge, int quality) {
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentRel = 父路径(relPath);
                String fileName = 末段(relPath);
                String parentId = 定位目录Id(treeUri, parentRel);
                if (parentId == null) {
                    return 失败("图片所在文件夹不存在：" + parentRel
                            + "（项目根=" + treeUriStr + "）").toString();
                }
                String docId = 找子文档Id(treeUri, parentId, fileName);
                if (docId == null) docId = 找子文档Id忽略大小写(treeUri, parentId, fileName);
                if (docId == null) {
                    String 现有 = 列目录文件名(treeUri, parentId);
                    return 失败("图片不存在：" + relPath + "；该文件夹现有：[" + 现有 + "]").toString();
                }
                Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                InputStream is = getContentResolver().openInputStream(docUri);
                try {
                    byte[] raw = 读字节(is);
                    if (raw == null || raw.length == 0) {
                        return 失败("图片为空（0 字节）：" + relPath).toString();
                    }
                    String mimeHint = 取扩展名(relPath);
                    JSONObject 压缩 = 压缩成DataUri(raw, maxEdge, quality, mimeHint);
                    if (!压缩.optBoolean("ok", false)) {
                        图片校验.结果 j = 图片校验.判定(raw, -1, mimeHint, false);
                        String 更准 = (j.原因 == null || j.原因.isEmpty()) ? "" : j.原因 + "；" + j.建议 + "；";
                        压缩.put("error", 压缩.optString("error") + "。" + 更准
                                + "（原始 " + raw.length + " 字节，扩展名 ." + mimeHint
                                + "，识别为" + 图片校验.类型中文名(j.类型)
                                + "，文件头：" + j.头hex + "）");
                    }
                    return 压缩.toString();
                } finally {
                    if (is != null) try { is.close(); } catch (Exception ignored) {}
                }
            } catch (Exception e) {
                return 失败("读取图片异常：" + e.getClass().getSimpleName() + ":" + e.getMessage()).toString();
            }
        }

        /** 检查项目里已有的图片是否完整可解码（项目内选图 / 文件树点图前调用），返回 JSON */
        @JavascriptInterface
        public String 检查项目图片(String treeUriStr, String relPath) {
            JSONObject r = new JSONObject();
            try {
                Uri treeUri = Uri.parse(treeUriStr);
                String parentId = 定位目录Id(treeUri, 父路径(relPath));
                if (parentId == null) return 失败("所在文件夹不存在：" + 父路径(relPath)).toString();
                String docId = 找子文档Id(treeUri, parentId, 末段(relPath));
                if (docId == null) docId = 找子文档Id忽略大小写(treeUri, parentId, 末段(relPath));
                if (docId == null) return 失败("图片不存在：" + relPath).toString();
                Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                long 声明大小 = 取文档大小(treeUri, docId);
                byte[] raw = 读文档字节(docUri);
                if (raw == null) {
                    // openInputStream 失败 / 授权失效 / 文件被占用：和“0 字节空文件”区分开
                    r.put("ok", false);
                    r.put("size", -1);
                    r.put("类型", "unknown");
                    r.put("原因", "读不到这个文件的内容（可能是项目文件夹授权失效、文件正被占用，或文件已被删除/移动）");
                    r.put("建议", "请重新打开/授权该项目文件夹，或在手机文件管理里确认这张图还在；也可以直接重新从相册选一张");
                    r.put("头hex", "");
                    return r.toString();
                }
                long size = raw.length;
                String ext = 取扩展名(relPath);
                boolean 可解码 = 图片可解码字节(raw);
                图片校验.结果 j = 图片校验.判定(raw, 声明大小, ext, 可解码);
                r.put("ok", j.ok);
                r.put("size", size);
                r.put("声明大小", 声明大小);
                r.put("类型", j.类型);
                r.put("原因", j.原因);
                r.put("建议", j.建议);
                r.put("头hex", j.头hex);
                if (j.ok) {
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
                    r.put("宽", o.outWidth);
                    r.put("高", o.outHeight);
                }
                return r.toString();
            } catch (Exception e) {
                return 失败("检查异常：" + e.getClass().getSimpleName() + ":" + e.getMessage()).toString();
            }
        }

        /**
         * v0.9.5 主入口：调起系统相册（MediaStore 媒体库）选图。
         * 相比 SAF 文档选择器，媒体库通道更可能直接拿到华为图库已下载的原图；
         * 选完在 Java 端解码→缩放→EXIF 旋转→重编码标准 JPEG 再写入项目，彻底规避云占位/HEIC/WebP/扩展名不符。
         */
        @JavascriptInterface
        public void pickImage(String treeUriStr, String dirRel) {
            待选图片treeUri = treeUriStr;
            待选图片目录 = (dirRel == null || dirRel.trim().isEmpty()) ? "images" : dirRel;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        // 首选 MediaStore 相册（ACTION_PICK），华为图库/相册会响应
                        Intent intent = new Intent(Intent.ACTION_PICK,
                                android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                        intent.setType("image/*");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(intent, 请求_选图片);
                    } catch (Exception e1) {
                        // 部分精简系统没有 ACTION_PICK 响应者，回退 ACTION_GET_CONTENT
                        try {
                            Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                            fallback.setType("image/*");
                            fallback.addCategory(Intent.CATEGORY_OPENABLE);
                            fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivityForResult(fallback, 请求_选图片);
                        } catch (Exception e2) {
                            待选图片treeUri = null;
                            通知前端选图失败("打不开系统相册：" + e2.getMessage()
                                    + "；可点「用文件管理器选」或「改用项目内选图」");
                        }
                    }
                }
            });
        }

        /** v0.9.5 兜底入口：SAF 文件管理器（ACTION_OPEN_DOCUMENT），可一级级浏览文件夹/相册/下载目录 */
        @JavascriptInterface
        public void pickImageFromFiles(String treeUriStr, String dirRel) {
            待选图片treeUri = treeUriStr;
            待选图片目录 = (dirRel == null || dirRel.trim().isEmpty()) ? "images" : dirRel;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        intent.setType("image/*");
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(intent, 请求_选文件管理器);
                    } catch (Exception e) {
                        待选图片treeUri = null;
                        通知前端选图失败("打不开系统文件选择器：" + e.getMessage());
                    }
                }
            });
        }

        /**
         * v1.0.16 新功能：把一段 base64 图片直接落盘成项目里的图片文件（.资源/img_时间戳.ext），
         * 返回 {"ok":true,"rel":"..."}；用于「把代码里的内联大图存成项目文件」。
         */
        @JavascriptInterface
        public String writeImageBase64ToProject(String treeUriStr, String dirRel, String b64, String ext) {
            try {
                if (treeUriStr == null || treeUriStr.isEmpty()) return "{\"ok\":false,\"error\":\"没有打开项目\"}";
                if (b64 == null || b64.isEmpty()) return "{\"ok\":false,\"error\":\"图片内容是空的\"}";
                String 干净 = b64.replace("data:image/", "").replaceAll("^[a-zA-Z0-9.+-]+;base64,", "").replaceAll("\\s", "");
                byte[] bytes = Base64.decode(干净, Base64.DEFAULT);
                if (bytes == null || bytes.length == 0) return "{\"ok\":false,\"error\":\"base64 解码后是空的\"}";
                String 用ext = (ext == null ? "jpg" : ext.toLowerCase());
                if (!用ext.matches("png|jpe?g|webp|gif|bmp")) 用ext = "jpg";
                String 时间戳 = new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(new java.util.Date());
                String 文件名 = "img_" + 时间戳 + "." + 用ext;
                String 目录 = (dirRel == null || dirRel.trim().isEmpty()) ? ".资源" : dirRel.trim();
                String rel = 写入图片字节到项目(Uri.parse(treeUriStr), 目录, 文件名, bytes);
                return "{\"ok\":true,\"rel\":\"" + rel.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}";
            } catch (Exception e) {
                String m = String.valueOf(e.getMessage()).replace("\\", "\\\\").replace("\"", "\\\"");
                return "{\"ok\":false,\"error\":\"" + m + "\"}";
            }
        }

        /**
         * v1.0.14 主入口：从系统「文件管理」选图（ACTION_OPEN_DOCUMENT，一级级浏览文件夹），
         * 选完解码/EXIF 旋转/压缩成标准 JPEG，写进项目 dirRel 目录（默认 .资源，隐藏目录，相册扫不到），
         * 通过 onPicked(相对项目根路径) 回传，前端只插一个短路径。不产生 base64 大字符串，避免 WebView 黑屏。
         */
        @JavascriptInterface
        public void pickImageToProject(String treeUriStr, String dirRel, int maxEdge, int quality) {
            待选图片treeUri = treeUriStr;
            待选图片目录 = (dirRel == null || dirRel.trim().isEmpty()) ? ".资源" : dirRel.trim();
            待选图最大边 = maxEdge > 0 ? maxEdge : 1280;
            待选图质量 = quality > 0 ? quality : 88;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        intent.setType("image/*");
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(intent, 请求_选图片);
                    } catch (Exception e) {
                        待选图片treeUri = null;
                        通知前端选图失败("打不开系统文件选择器：" + e.getMessage());
                    }
                }
            });
        }

        /**
         * v1.0.17 旧入口：从系统「文件管理」选图（ACTION_OPEN_DOCUMENT，一级级浏览文件夹），
         * 选出后只在内存里解码/缩放/重编码成 JPEG，再以 data:image/jpeg;base64 返回给前端直接嵌进代码。
         * 全程不往项目写图片文件、不写相册，所以相册不会多出照片。
         */
        @JavascriptInterface
        public void pickImageInline(int maxEdge, int quality) {
            待选图最大边 = (maxEdge > 0 && maxEdge <= 4096) ? maxEdge : 1280;
            待选图质量 = (quality >= 30 && quality <= 100) ? quality : 85;
            内联图片缓存 = "";
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        intent.setType("image/*");
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(intent, 请求_内联选图);
                    } catch (Exception e) {
                        通知前端选图失败("打不开系统文件选择器：" + e.getMessage());
                    }
                }
            });
        }

        /** v1.0.17：取最近一次文件管理选图得到的 data URI（空串表示没有） */
        @JavascriptInterface
        public String 取内联图片() {
            String s = 内联图片缓存;
            内联图片缓存 = "";   // v1.0.15：取完立刻释放，避免几百 KB~几 MB 的 base64 常驻内存
            return s == null ? "" : s;
        }

        /** 下载网络图片并压缩成 data URI（导出全内联时用，同步阻塞 JS 桥线程） */
        @JavascriptInterface
        public String downloadImageBase64(String urlStr, int maxEdge, int quality) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) LNYE-Editor");
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code != 200) return 失败("HTTP " + code).toString();
                InputStream is = conn.getInputStream();
                try {
                    byte[] raw = 读字节(is);
                    if (raw == null || raw.length == 0) return 失败("下载内容为空").toString();
                    String mimeHint = 取扩展名(urlStr);
                    return 压缩成DataUri(raw, maxEdge, quality, mimeHint).toString();
                } finally {
                    if (is != null) try { is.close(); } catch (Exception ignored) {}
                }
            } catch (Exception e) {
                return 失败("下载失败：" + e.getMessage()).toString();
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        /** v0.9.6：前端切换/打开项目时同步当前项目 treeUri，供原生资源拦截器读 SAF 文件。
         *  v1.0.16：第二参 rootRel 为子文件夹项目在授权树内的相对目录（如 项目A），根级项目传空串。 */
        @JavascriptInterface
        public void setCurrentProject(String treeUriStr, String rootRel) {
            if (treeUriStr != null && !treeUriStr.trim().isEmpty()) 当前项目treeUri = treeUriStr.trim();
            当前项目根rel = rootRel == null ? "" : rootRel.trim().replaceAll("^/+|/+$", "");
        }

        /** v1.0.16：直接登记一个"子文件夹项目"（同一授权树 + rootRel），不做嵌套拒绝；
         *  供 App 内「把文件夹设为独立项目 / 新建项目」使用，全程不需要系统文件夹选择器。 */
        @JavascriptInterface
        public String 添加项目记录(String treeUriStr, String 名称, String rootRel) {
            try {
                JSONArray arr = 读项目数组();
                String rr = rootRel == null ? "" : rootRel.trim().replaceAll("^/+|/+$", "");
                boolean 有 = false;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o != null && treeUriStr.equals(o.optString("uri"))
                            && rr.equals(o.optString("rootRel", ""))) {
                        try { o.put("name", 名称); } catch (Exception ignored) {}
                        有 = true;
                        break;
                    }
                }
                if (!有) {
                    JSONObject o = new JSONObject();
                    o.put("uri", treeUriStr);
                    o.put("name", 名称);
                    if (!rr.isEmpty()) o.put("rootRel", rr);
                    arr.put(o);
                }
                存项目数组(arr);
                return 成功().toString();
            } catch (Exception e) {
                return 失败(e.getMessage()).toString();
            }
        }

        /** v0.9.6：缓存待预览的 HTML（拦截器对虚拟文档地址 __preview__ 返回它） */
        @JavascriptInterface
        public void setPreviewHtml(String html) {
            预览HTML = html;
        }

        /**
         * v0.9.6：粘贴网络图片网址 → 下载 → 校验/重编码标准 JPEG → 存入项目 dirRel（默认 images）。
         * 与相册选图走同一套校验/重编码/回读管线，返回 {ok,rel,error}。
         */
        @JavascriptInterface
        public String downloadImageToProject(String treeUri, String urlStr, String dirRel) {
            try {
                if (urlStr == null || urlStr.trim().isEmpty()) return 失败("网址为空").toString();
                String u = urlStr.trim();
                String low = u.toLowerCase(java.util.Locale.US);
                if (!low.startsWith("http://") && !low.startsWith("https://")) {
                    return 失败("只支持 http(s) 开头的图片网址").toString();
                }
                // 优先用前端显式传入的项目 uri（与 writeFile/listTree 一致），为空再回退拦截器同步的当前项目
                String 项目uri = (treeUri != null && !treeUri.trim().isEmpty()) ? treeUri.trim() : 当前项目treeUri;
                if (项目uri == null || 项目uri.isEmpty()) {
                    return 失败("还没有打开项目文件夹").toString();
                }
                byte[] raw = 下载字节(u);
                if (raw == null || raw.length == 0) {
                    return 失败("下载内容为空（网址可能失效、需要登录，或当前网络不通）").toString();
                }
                String 源ext = 取扩展名(u);
                String 目录 = (dirRel == null || dirRel.trim().isEmpty()) ? "images" : dirRel.trim();
                String rel = 校验重编码写入(raw, -1, 源ext, Uri.parse(项目uri), 目录);
                JSONObject r = new JSONObject();
                r.put("ok", true);
                r.put("rel", rel);
                return r.toString();
            } catch (Exception e) {
                return 失败("网址下载失败：" + e.getMessage()).toString();
            }
        }
    }

    /* ===================== 图片处理辅助 ===================== */

    private byte[] 读字节(InputStream is) throws Exception {
        if (is == null) return new byte[0];
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    /** 只解析尺寸判断字节是否为可解码图片（inJustDecodeBounds 不分配像素内存） */
    private boolean 图片可解码字节(byte[] raw) {
        if (raw == null || raw.length == 0) return false;
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
            return o.outWidth > 0 && o.outHeight > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** 读项目里某个文档的全部字节（用于回读校验 / 项目内图片检查） */
    private byte[] 读文档字节(Uri docUri) {
        InputStream is = null;
        try {
            is = getContentResolver().openInputStream(docUri);
            return is == null ? null : 读字节(is);
        } catch (Exception e) {
            return null;
        } finally {
            if (is != null) try { is.close(); } catch (Exception ignored) {}
        }
    }

    /** 按项目根相对路径定位 SAF 文档 Uri（逐级找目录 + 末段找文件，忽略大小写兜底），找不到返回 null */
    private Uri 定位文件Uri(Uri treeUri, String rel) throws Exception {
        if (rel == null || rel.trim().isEmpty()) return null;
        String parentRel = 父路径(rel);
        String fileName = 末段(rel);
        String parentId = 定位目录Id(treeUri, parentRel);
        if (parentId == null) return null;
        String docId = 找子文档Id(treeUri, parentId, fileName);
        if (docId == null) docId = 找子文档Id忽略大小写(treeUri, parentId, fileName);
        if (docId == null) return null;
        return android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
    }

    /** 拦截器找不到资源时返回 404 文本响应（避免 WebView 用默认错误页，且把原因直接显示在预览里） */
    private WebResourceResponse 拦截404(String msg) {
        String 安全 = String.valueOf(msg).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
        String body = "<!doctype html><html><head><meta charset='utf-8'><style>"
                + "body{font-family:sans-serif;padding:24px;color:#b91c1c;line-height:1.7}"
                + "code{background:#fef2f2;padding:2px 6px;border-radius:4px;word-break:break-all}</style></head>"
                + "<body><b>图片 / 资源加载失败</b><br><code>" + 安全 + "</code></body></html>";
        return new WebResourceResponse("text/html", "UTF-8", 404, "Not Found", null,
                new ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    /** 通道一：openInputStream 读源 Uri，失败/空返回 null */
    private byte[] 尝试读流(Uri src) {
        InputStream is = null;
        try {
            is = getContentResolver().openInputStream(src);
            if (is == null) return null;
            return 读字节(is);
        } catch (Exception e) {
            return null;
        } finally {
            if (is != null) try { is.close(); } catch (Exception ignored) {}
        }
    }

    /** 通道二：AssetFileDescriptor 读源 Uri（部分华为/媒体 Provider 下比 openInputStream 更完整） */
    private byte[] 尝试读AssetFD(Uri src) {
        android.content.res.AssetFileDescriptor afd = null;
        InputStream is = null;
        try {
            afd = getContentResolver().openAssetFileDescriptor(src, "r");
            if (afd == null) return null;
            is = afd.createInputStream();
            return 读字节(is);
        } catch (Exception e) {
            return null;
        } finally {
            if (is != null) try { is.close(); } catch (Exception ignored) {}
            if (afd != null) try { afd.close(); } catch (Exception ignored) {}
        }
    }

    /**
     * 健壮读取相册/文件源图片字节（v0.9.4）：
     * 1) openInputStream 最多试 3 次，每次间隔 500ms——华为云相册的云占位可能在这期间被系统下载成原图；
     * 2) 若声明大小已知，读到接近声明大小、或已能解码，就提前返回；
     * 3) 通道一拿不到完整内容时，再用 AssetFileDescriptor 兜底；
     * 4) 最终仍可能返回小的占位字节，交给 图片校验.判定 拦截，绝不把坏文件写进项目。
     */
    private byte[] 读取源图片字节(Uri src, long 声明大小) {
        byte[] best = null;
        for (int attempt = 1; attempt <= 3; attempt++) {
            byte[] data = 尝试读流(src);
            if (data != null && data.length > 0) {
                if (best == null || data.length > best.length) best = data;
                boolean 够大 = data.length >= 1024;
                boolean 完整 = 声明大小 <= 0 || data.length >= 声明大小 * 0.95;
                if (够大 && (完整 || 图片可解码字节(data))) return data;
            }
            if (attempt < 3) {
                try { Thread.sleep(500); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
            }
        }
        byte[] afd = 尝试读AssetFD(src);
        if (afd != null && afd.length > 0 && (best == null || afd.length > best.length)) best = afd;
        return best;
    }

    private String 取扩展名(String nameOrUrl) {
        if (nameOrUrl == null) return "";
        String s = nameOrUrl;
        int q = s.indexOf('?');
        if (q >= 0) s = s.substring(0, q);
        int slash = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
        if (slash >= 0) s = s.substring(slash + 1);
        int dot = s.lastIndexOf('.');
        if (dot < 0 || dot == s.length() - 1) return "";
        return s.substring(dot + 1).toLowerCase();
    }

    private String 取显示名(Uri uri) {
        String name = null;
        try {
            Cursor c = getContentResolver().query(uri,
                    new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null) {
                if (c.moveToFirst()) name = c.getString(0);
                c.close();
            }
        } catch (Exception ignored) {}
        if (name == null) name = uri.getLastPathSegment();
        return name == null ? "image.jpg" : name;
    }

    /** 把相册 Uri 的图片复制到项目 dirRel/文件名；指定目录失败时自动降级到根 images/，返回相对项目根路径 */
    private String 复制图片到项目(Uri src, Uri treeUri, String dirRel, String 文件名) throws Exception {
        try {
            return 复制到指定目录(src, treeUri, dirRel, 文件名);
        } catch (Exception e) {
            String 目标 = (dirRel == null || dirRel.trim().isEmpty()) ? "images" : dirRel.trim();
            if (!"images".equals(目标)) {
                try {
                    return 复制到指定目录(src, treeUri, "images", 文件名);
                } catch (Exception e2) {
                    throw new Exception("存到「" + 目标 + "」失败：" + e.getMessage()
                            + "；改存根 images 也失败：" + e2.getMessage());
                }
            }
            throw e;
        }
    }

    private String 复制到指定目录(Uri src, Uri treeUri, String dirRel, String 文件名) throws Exception {
        String dirId = 确保目录(treeUri, dirRel);
        Uri dirUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, dirId);
        String ext = 取扩展名(文件名);
        String mime = "image/jpeg";
        if ("png".equals(ext)) mime = "image/png";
        else if ("webp".equals(ext)) mime = "image/webp";
        else if ("gif".equals(ext)) mime = "image/gif";
        else if ("svg".equals(ext)) mime = "image/svg+xml";

        long 源大小 = 取源大小(src);

        // v0.9.4：先把源图完整读出来（多通道 + 云占位自动重试），复制前就校验，坏图绝不写进项目
        byte[] raw = 读取源图片字节(src, 源大小);
        if (raw == null || raw.length == 0) {
            throw new Exception("读不到图片内容（系统返回空），请在相册里点开这张图等它加载完再选，或换一张本地图片");
        }
        boolean 源可解码 = 图片可解码字节(raw);
        图片校验.结果 判定 = 图片校验.判定(raw, 源大小, ext, 源可解码);
        if (!判定.ok) {
            throw new Exception(判定.原因 + "；" + 判定.建议
                    + "（源声明 " + (源大小 > 0 ? 源大小 + " 字节" : "大小未知")
                    + "，实际读到 " + raw.length + " 字节，文件头：" + 判定.头hex + "）");
        }

        // 去重：同名且内容大小一致 → 认为是同一张图，直接复用，不重复复制、不占空间
        String 最终名 = 文件名;
        String 同名Id = 找子文档Id(treeUri, dirId, 文件名);
        if (同名Id != null) {
            long 已有大小 = 取文档大小(treeUri, 同名Id);
            if (已有大小 == raw.length) {
                return (dirRel == null || dirRel.isEmpty()) ? 文件名 : dirRel + "/" + 文件名;
            }
            // 同名但内容不同：加序号，避免覆盖旧图
            String 主名 = 主文件名(文件名);
            String 后缀 = ext.isEmpty() ? "" : "." + ext;
            for (int i = 1; i < 1000; i++) {
                String 候选 = 主名 + "_" + i + 后缀;
                if (找子文档Id(treeUri, dirId, 候选) == null) { 最终名 = 候选; break; }
            }
        }

        ContentValues cv = new ContentValues();
        cv.put(android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME, 最终名);
        cv.put(android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE, mime);
        Uri dst = android.provider.DocumentsContract.createDocument(getContentResolver(), dirUri, mime, 最终名);
        if (dst == null) throw new Exception("创建图片文件失败");
        OutputStream out = null;
        try {
            out = getContentResolver().openOutputStream(dst);
            if (out == null) throw new Exception("打开写入流失败");
            out.write(raw);
            out.flush();
        } finally {
            if (out != null) try { out.close(); } catch (Exception ignored) {}
        }

        // 写入后回读校验：防止 SAF 写入截断 / 云盘目录占位
        byte[] 回读 = 读文档字节(dst);
        if (回读 == null || 回读.length != raw.length || !图片可解码字节(回读)) {
            try { getContentResolver().delete(dst, null, null); } catch (Exception ignored) {}
            throw new Exception("写入项目后校验失败（回读 " + (回读 == null ? 0 : 回读.length)
                    + " 字节，应为 " + raw.length + " 字节），已自动删除坏文件；请换一张本地完整图片重试");
        }

        // createDocument 遇到重名可能自动改成「xxx (1).jpg」，回读真实文件名，避免前端插入的路径和实际文件不一致
        String 实际名 = 最终名;
        try {
            Cursor c = getContentResolver().query(dst,
                    new String[]{android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null, null, null);
            if (c != null) {
                if (c.moveToFirst()) {
                    String dn = c.getString(0);
                    if (dn != null && !dn.trim().isEmpty()) 实际名 = dn.trim();
                }
                c.close();
            }
        } catch (Exception ignored) {}
        return (dirRel == null || dirRel.isEmpty()) ? 实际名 : dirRel + "/" + 实际名;
    }

    /**
     * v0.9.5 选图统一管线：读源字节 → 魔数校验 → Bitmap 解码/缩放/EXIF 旋转 → 重编码标准 JPEG
     * → 以固定时间戳文件名写入项目 images/（同名加序号）→ 回读校验。
     * 保证写进项目的一定是可解码的标准 JPEG，彻底规避云占位/HEIC/WebP/扩展名与内容不符/源名带空格括号。
     * 返回相对项目根的路径（如 images/img_20261215_210500.jpg）。
     */
    private String 解码重编码写入项目(Uri src, Uri treeUri, String dirRel) throws Exception {
        return 解码重编码写入项目(src, treeUri, dirRel, 1280, 88);
    }

    private String 解码重编码写入项目(Uri src, Uri treeUri, String dirRel, int maxEdge, int quality) throws Exception {
        long 声明大小 = 取源大小(src);
        byte[] raw = 读取源图片字节(src, 声明大小);
        if (raw == null || raw.length == 0) {
            throw new Exception("读不到图片内容（系统返回空）。如果是华为云相册，请先在相册里点开这张图、等它下载到本地（画面变清晰）后再选；也可以改用「用文件管理器选」或「改用项目内选图」。");
        }
        String 源名 = 取显示名(src);
        String 源ext = 取扩展名(源名);
        return 校验重编码写入(raw, 声明大小, 源ext, treeUri, dirRel, maxEdge, quality);
    }

    /** v0.9.6：相册选图与网址下载共用的「校验 → 解码重编码 → 时间戳命名 → 写入 → 回读校验」管线 */
    private String 校验重编码写入(byte[] raw, long 声明大小, String 源ext, Uri treeUri, String dirRel) throws Exception {
        return 校验重编码写入(raw, 声明大小, 源ext, treeUri, dirRel, 1280, 88);
    }

    private String 校验重编码写入(byte[] raw, long 声明大小, String 源ext, Uri treeUri, String dirRel, int maxEdge, int quality) throws Exception {
        if (raw == null || raw.length == 0) {
            throw new Exception("图片内容为空。");
        }
        boolean 可解码 = 图片可解码字节(raw);
        图片校验.结果 判定 = 图片校验.判定(raw, 声明大小, 源ext, 可解码);
        if (!判定.ok) {
            throw new Exception(判定.原因 + "；" + 判定.建议
                    + "（源声明 " + (声明大小 > 0 ? 声明大小 + " 字节" : "大小未知")
                    + "，实际读到 " + raw.length + " 字节，文件头：" + 判定.头hex + "）");
        }
        if (maxEdge < 200) maxEdge = 1280;
        if (quality < 30) quality = 88;
        if (quality > 100) quality = 100;
        byte[] jpeg = 解码重编码Jpeg(raw, maxEdge, quality);
        if (jpeg == null || jpeg.length == 0) {
            throw new Exception("图片能识别但解码/重编码失败（可能是 HEIC/HEIF 或云端未下载完整）。请在相册点开原图等它下载完，或先在相册/文件管理里另存为 JPG/PNG 后再选。");
        }
        String 时间戳 = new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(new java.util.Date());
        String 文件名 = "img_" + 时间戳 + ".jpg";
        return 写入图片字节到项目(treeUri, dirRel, 文件名, jpeg);
    }

    /** v0.9.6：下载网络图片字节（UA/超时/跟随重定向），供「粘贴网址下载到项目」使用 */
    private byte[] 下载字节(String urlStr) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36");
            conn.setRequestProperty("Accept", "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8");
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code);
            InputStream is = null;
            byte[] raw;
            try {
                is = conn.getInputStream();
                raw = 读字节(is);
            } finally {
                if (is != null) try { is.close(); } catch (Exception ignored) {}
            }
            return raw;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** 解码任意支持的位图 → 最长边 ≤1280 缩放 → EXIF 方向矫正 → 统一重编码为 JPEG（质量 88），失败返回 null */
    private byte[] 解码重编码Jpeg(byte[] raw) {
        return 解码重编码Jpeg(raw, 1280, 88);
    }

    /** v1.0.17：可指定最长边与 JPEG 质量的版本（文件管理选图 → 内联 base64 用） */
    private byte[] 解码重编码Jpeg(byte[] raw, int maxEdge, int quality) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
            int w0 = bounds.outWidth, h0 = bounds.outHeight;
            if (w0 <= 0 || h0 <= 0) return null;

            if (maxEdge <= 0) maxEdge = 1280;
            if (quality <= 0 || quality > 100) quality = 88;
            int sample = 1;
            int 最大边 = Math.max(w0, h0);
            while (最大边 / sample > maxEdge * 2) sample *= 2;

            BitmapFactory.Options opt = new BitmapFactory.Options();
            opt.inSampleSize = sample;
            Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length, opt);
            if (bmp == null) return null;

            // EXIF 方向矫正（手机竖拍 / 相册图）；android.media.ExifInterface 的 InputStream 构造需 API24+，
            // 低版本直接跳过（不影响写入，仅不自动旋转），避免 NoSuchMethodError(Error 无法被 catch Exception 接住)
            int 旋转 = 0;
            if (android.os.Build.VERSION.SDK_INT >= 24) {
                try {
                    ExifInterface exif = new ExifInterface(new java.io.ByteArrayInputStream(raw));
                    int ori = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                    if (ori == ExifInterface.ORIENTATION_ROTATE_90) 旋转 = 90;
                    else if (ori == ExifInterface.ORIENTATION_ROTATE_180) 旋转 = 180;
                    else if (ori == ExifInterface.ORIENTATION_ROTATE_270) 旋转 = 270;
                } catch (Exception ignored) {}
            }
            if (旋转 != 0) {
                Matrix m = new Matrix();
                m.postRotate(旋转);
                Bitmap 转 = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
                if (转 != null) { if (转 != bmp) bmp.recycle(); bmp = 转; }
            }

            // 等比缩放到最长边 ≤ maxEdge
            int w = bmp.getWidth(), h = bmp.getHeight();
            int 长边 = Math.max(w, h);
            if (长边 > maxEdge) {
                float 比例 = (float) maxEdge / 长边;
                int nw = Math.max(1, Math.round(w * 比例));
                int nh = Math.max(1, Math.round(h * 比例));
                Bitmap 缩 = Bitmap.createScaledBitmap(bmp, nw, nh, true);
                if (缩 != null) { if (缩 != bmp) bmp.recycle(); bmp = 缩; }
            }

            // JPEG 无透明通道：若有 alpha 先铺白底，避免透明区域变黑
            if (bmp.hasAlpha()) {
                Bitmap 底 = Bitmap.createBitmap(bmp.getWidth(), bmp.getHeight(), Bitmap.Config.ARGB_8888);
                android.graphics.Canvas c = new android.graphics.Canvas(底);
                c.drawColor(android.graphics.Color.WHITE);
                c.drawBitmap(bmp, 0, 0, null);
                bmp.recycle();
                bmp = 底;
            }

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            boolean ok = bmp.compress(Bitmap.CompressFormat.JPEG, quality, bos);
            bmp.recycle();
            if (!ok) return null;
            return bos.toByteArray();
        } catch (Exception e) {
            return null;
        }
    }

    /** 把已重编码的 JPEG 字节写入项目 dirRel/文件名；指定目录失败自动降级根 .资源；返回相对根路径 */
    private String 写入图片字节到项目(Uri treeUri, String dirRel, String 文件名, byte[] bytes) throws Exception {
        String 目标目录 = (dirRel == null || dirRel.trim().isEmpty()) ? ".资源" : dirRel.trim();
        try {
            return 写入图片到指定目录(treeUri, 目标目录, 文件名, bytes);
        } catch (Exception e) {
            if (!".资源".equals(目标目录)) {
                try {
                    return 写入图片到指定目录(treeUri, ".资源", 文件名, bytes);
                } catch (Exception e2) {
                    throw new Exception("存到「" + 目标目录 + "」失败：" + e.getMessage()
                            + "；改存根 .资源 也失败：" + e2.getMessage());
                }
            }
            throw e;
        }
    }

    /** 在指定目录创建图片文件、写字节、回读校验、返回真实相对路径 */
    /** v1.0.15：确保目录里有 .nomedia（存在就跳过，失败不影响写图） */
    private void 确保诺媒体文件(Uri treeUri, String dirId) {
        try {
            if (找子文档Id(treeUri, dirId, ".nomedia") != null) return;
            Uri dirUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, dirId);
            Uri nm = android.provider.DocumentsContract.createDocument(getContentResolver(), dirUri, "application/octet-stream", ".nomedia");
            if (nm == null) return;
            OutputStream o = null;
            try {
                o = getContentResolver().openOutputStream(nm);
                if (o != null) { o.write(new byte[0]); o.flush(); }
            } finally {
                if (o != null) try { o.close(); } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
    }

    private String 写入图片到指定目录(Uri treeUri, String dirRel, String 文件名, byte[] bytes) throws Exception {
        String dirId = 确保目录(treeUri, dirRel);
        Uri dirUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, dirId);

        // v1.0.15：给图片目录补一个 .nomedia —— Android 媒体扫描器看到它就整目录跳过，
        // 就算目录名不以点开头、就算某些 ROM 会扫 Documents，相册也绝对不会多出照片。
        确保诺媒体文件(treeUri, dirId);

        // 同名加序号（同一秒连选两张）
        String 最终名 = 文件名;
        if (找子文档Id(treeUri, dirId, 文件名) != null) {
            String 主名 = 主文件名(文件名);
            for (int i = 1; i < 1000; i++) {
                String 候选 = 主名 + "_" + i + ".jpg";
                if (找子文档Id(treeUri, dirId, 候选) == null) { 最终名 = 候选; break; }
            }
        }

        ContentValues cv = new ContentValues();
        cv.put(android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME, 最终名);
        cv.put(android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE, "image/jpeg");
        Uri dst = android.provider.DocumentsContract.createDocument(getContentResolver(), dirUri, "image/jpeg", 最终名);
        if (dst == null) throw new Exception("创建图片文件失败");
        OutputStream out = null;
        try {
            out = getContentResolver().openOutputStream(dst);
            if (out == null) throw new Exception("打开写入流失败");
            out.write(bytes);
            out.flush();
        } finally {
            if (out != null) try { out.close(); } catch (Exception ignored) {}
        }

        // 回读校验：长度一致 + 可解码，否则删除坏文件
        byte[] 回读 = 读文档字节(dst);
        if (回读 == null || 回读.length != bytes.length || !图片可解码字节(回读)) {
            try { getContentResolver().delete(dst, null, null); } catch (Exception ignored) {}
            throw new Exception("写入项目后校验失败（回读 " + (回读 == null ? 0 : 回读.length)
                    + " 字节，应为 " + bytes.length + " 字节），已自动删除；请换一张本地完整图片重试");
        }

        // 回读真实文件名（SAF 可能自动加 (1)）
        String 实际名 = 最终名;
        try {
            Cursor c = getContentResolver().query(dst,
                    new String[]{android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null, null, null);
            if (c != null) {
                if (c.moveToFirst()) {
                    String dn = c.getString(0);
                    if (dn != null && !dn.trim().isEmpty()) 实际名 = dn.trim();
                }
                c.close();
            }
        } catch (Exception ignored) {}
        return (dirRel == null || dirRel.isEmpty()) ? 实际名 : dirRel + "/" + 实际名;
    }

    /** 取源 Uri 声明的大小（字节），未知返回 -1 */
    private long 取源大小(Uri uri) {
        Cursor c = null;
        try {
            c = getContentResolver().query(uri,
                    new String[]{android.provider.OpenableColumns.SIZE}, null, null, null);
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) {}
        finally { if (c != null) c.close(); }
        return -1;
    }

    /** 取项目内某个文档的大小（字节），失败返回 -1 */
    private long 取文档大小(Uri treeUri, String docId) {
        try {
            Uri docUri = android.provider.DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            Cursor c = getContentResolver().query(docUri,
                    new String[]{android.provider.DocumentsContract.Document.COLUMN_SIZE}, null, null, null);
            if (c != null) {
                long s = -1;
                if (c.moveToFirst() && !c.isNull(0)) s = c.getLong(0);
                c.close();
                return s;
            }
        } catch (Exception ignored) {}
        return -1;
    }

    /** 只解析图片尺寸判断是否为可识别图片（inJustDecodeBounds 不分配像素内存） */
    private boolean 图片可解码(Uri docUri) {
        InputStream is = null;
        try {
            is = getContentResolver().openInputStream(docUri);
            if (is == null) return false;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeStream(is, null, o);
            return o.outWidth > 0 && o.outHeight > 0;
        } catch (Exception e) {
            return false;
        } finally {
            if (is != null) try { is.close(); } catch (Exception ignored) {}
        }
    }

    /** 去掉扩展名的主文件名（委托纯 Java 校验类，便于后台单测） */
    private String 主文件名(String 文件名) {
        return 图片校验.主文件名(文件名);
    }

    /** 清洗源显示名作为项目内文件名（委托纯 Java 校验类） */
    private String 清洗文件名(String 原名, String ext) {
        return 图片校验.清洗文件名(原名, ext);
    }

    /** 解码→按最长边缩放→EXIF 旋转→压缩，返回 {ok,data,mime,width,height,size} */
    private JSONObject 压缩成DataUri(byte[] raw, int maxEdge, int quality, String mimeHint) {
        JSONObject r = new JSONObject();
        try {
            if (maxEdge <= 0) maxEdge = 1280;
            if (quality <= 0 || quality > 100) quality = 80;

            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
            int w0 = bounds.outWidth, h0 = bounds.outHeight;
            if (w0 <= 0 || h0 <= 0) return 失败("无法识别的图片格式");

            int sample = 1;
            int 最大边 = Math.max(w0, h0);
            while (最大边 / sample > maxEdge * 2) sample *= 2;

            BitmapFactory.Options opt = new BitmapFactory.Options();
            opt.inSampleSize = sample;
            Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length, opt);
            if (bmp == null) return 失败("图片解码失败");

            // EXIF 方向矫正（手机竖拍照片）
            int 旋转 = 0;
            try {
                ExifInterface exif = new ExifInterface(new java.io.ByteArrayInputStream(raw));
                int ori = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                if (ori == ExifInterface.ORIENTATION_ROTATE_90) 旋转 = 90;
                else if (ori == ExifInterface.ORIENTATION_ROTATE_180) 旋转 = 180;
                else if (ori == ExifInterface.ORIENTATION_ROTATE_270) 旋转 = 270;
            } catch (Exception ignored) {}
            if (旋转 != 0) {
                Matrix m = new Matrix();
                m.postRotate(旋转);
                Bitmap 转 = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
                if (转 != null) { if (转 != bmp) bmp.recycle(); bmp = 转; }
            }

            // 等比缩放到最长边 ≤ maxEdge
            int w = bmp.getWidth(), h = bmp.getHeight();
            int 长边 = Math.max(w, h);
            if (长边 > maxEdge) {
                float 比例 = (float) maxEdge / 长边;
                int nw = Math.max(1, Math.round(w * 比例));
                int nh = Math.max(1, Math.round(h * 比例));
                Bitmap 缩 = Bitmap.createScaledBitmap(bmp, nw, nh, true);
                if (缩 != null) { if (缩 != bmp) bmp.recycle(); bmp = 缩; }
            }

            boolean 有透明 = bmp.hasAlpha();
            String mime;
            Bitmap.CompressFormat fmt;
            if (有透明 || "png".equals(mimeHint) || "webp".equals(mimeHint) || "gif".equals(mimeHint)) {
                mime = "image/png";
                fmt = Bitmap.CompressFormat.PNG;
            } else {
                mime = "image/jpeg";
                fmt = Bitmap.CompressFormat.JPEG;
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(fmt, quality, bos);
            byte[] out = bos.toByteArray();
            int 最终宽 = bmp.getWidth(), 最终高 = bmp.getHeight();
            bmp.recycle();

            String b64 = Base64.encodeToString(out, Base64.NO_WRAP);
            r.put("ok", true);
            r.put("mime", mime);
            r.put("width", 最终宽);
            r.put("height", 最终高);
            r.put("size", out.length);
            r.put("data", "data:" + mime + ";base64," + b64);
            return r;
        } catch (Exception e) {
            return 失败("压缩图片失败：" + e.getMessage());
        }
    }

    private void 通知前端选图成功(final String relPath) {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    网页.evaluateJavascript(
                            "window.LNYE图片回调&&window.LNYE图片回调.onPicked&&window.LNYE图片回调.onPicked("
                                    + JSONObject.quote(relPath) + ");", null);
                }
            }
        });
    }

    private void 通知前端内联图片成功(final int size) {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    网页.evaluateJavascript(
                            "window.LNYE图片回调&&window.LNYE图片回调.onInline&&window.LNYE图片回调.onInline("
                                    + size + ");", null);
                }
            }
        });
    }

    private void 通知前端选图失败(final String 信息) {
        网页.post(new Runnable() {
            @Override
            public void run() {
                if (网页 != null) {
                    网页.evaluateJavascript(
                            "window.LNYE图片回调&&window.LNYE图片回调.onError&&window.LNYE图片回调.onError("
                                    + JSONObject.quote(信息) + ");", null);
                }
            }
        });
    }

    @Override
    public void onBackPressed() {
        if (网页 != null && 网页.canGoBack()) {
            网页.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (网页 != null) {
            网页.destroy();
            网页 = null;
        }
        super.onDestroy();
    }
}
