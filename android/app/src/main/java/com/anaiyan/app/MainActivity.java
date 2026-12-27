package com.anaiyan.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import java.io.IOException;

/** Shows the live website, so every website update appears here without reinstalling. */
public class MainActivity extends Activity {
  private static final int PICK = 1, SHOOT = 2;
  private WebView web;
  private LinearLayout error;
  private boolean failed;
  private ValueCallback<Uri[]> picking;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(getColor(R.color.brand));
    web = new WebView(this);
    root.addView(web);
    error = new LinearLayout(this);
    error.setOrientation(LinearLayout.VERTICAL);
    error.setGravity(Gravity.CENTER);
    error.setBackgroundColor(0xFFEFF7F6);
    TextView text = new TextView(this);
    text.setText(R.string.offline); text.setTextSize(20); text.setGravity(Gravity.CENTER); text.setTextColor(getColor(R.color.brand));
    Button retry = new Button(this);
    retry.setText(R.string.retry); retry.setAllCaps(false);
    retry.setOnClickListener(v -> { if (web.getUrl() == null) web.loadUrl(BuildConfig.SITE_URL); else web.reload(); });
    error.addView(text);
    error.addView(retry, new LinearLayout.LayoutParams(-2, -2));
    error.setVisibility(View.GONE);
    root.addView(error);
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, all) -> {
        Insets i = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setUserAgentString(s.getUserAgentString() + " AnaiyanApp/1");
    web.addJavascriptInterface(new Object() {
      @JavascriptInterface public void send(String jpg, String text, String phone) { share(jpg, text, phone); }
      @JavascriptInterface public void pdf(String data, String name) { sharePdf(data, name); }
    }, "AnaiyanShare");
    Uri site = Uri.parse(BuildConfig.SITE_URL);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme()) && site.getHost().equals(u.getHost())) return false;
        // WhatsApp, phone calls and other sites open in their own app
        if (r.isForMainFrame() && ("https".equals(u.getScheme()) || "tel".equals(u.getScheme()))) {
          try { startActivity(new Intent("tel".equals(u.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
        }
        return true;
      }
      @Override public void onPageStarted(WebView v, String url, Bitmap icon) { failed = false; }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) { failed = true; error.setVisibility(View.VISIBLE); }
      }
      @Override public void onPageFinished(WebView v, String url) { if (!failed) error.setVisibility(View.GONE); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = cb;
        if (p.isCaptureEnabled() && shoot()) return true;
        try { startActivityForResult(p.createIntent(), PICK); return true; }
        catch (ActivityNotFoundException e) { picking = null; return false; }
      }
    });
    if (state == null || web.restoreState(state) == null) web.loadUrl(BuildConfig.SITE_URL);
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
  }
  /** Opens the camera app; false when the phone has none, and the gallery opens instead. */
  private boolean shoot() {
    PhotoProvider.file(this).delete();
    int allow = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, PhotoProvider.PHOTO).addFlags(allow);
    i.setClipData(ClipData.newRawUri(null, PhotoProvider.PHOTO));
    try { startActivityForResult(i, SHOOT); return true; } catch (ActivityNotFoundException e) { return false; }
  }
  /** Sends a picture made by the website to WhatsApp: straight to one number, or to WhatsApp's own list of people and groups. */
  private void share(String jpg, String text, String phone) {
    Uri uri;
    try { uri = PhotoProvider.save(this, Base64.decode(jpg, Base64.DEFAULT), "photo.jpg"); }
    catch (IOException | IllegalArgumentException e) { runOnUiThread(() -> Toast.makeText(this, R.string.share_failed, Toast.LENGTH_LONG).show()); return; }
    Intent i = new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    i.setClipData(ClipData.newRawUri(null, uri));
    runOnUiThread(() -> {
      for (String app : new String[] { "com.whatsapp", "com.whatsapp.w4b" }) {
        Intent to = new Intent(i).setPackage(app);
        if (phone.matches("\\d{8,15}")) to.putExtra("jid", phone + "@s.whatsapp.net");
        try { startActivity(to); return; } catch (ActivityNotFoundException ignored) { }
      }
      startActivity(Intent.createChooser(i, null));
    });
  }
  /** Hands a report to whichever app the person picks: WhatsApp, mail, Drive or a printer. */
  private void sharePdf(String data, String name) {
    Uri uri;
    try { uri = PhotoProvider.save(this, Base64.decode(data, Base64.DEFAULT), name); }
    catch (IOException | IllegalArgumentException e) { runOnUiThread(() -> Toast.makeText(this, R.string.share_failed, Toast.LENGTH_LONG).show()); return; }
    Intent i = new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    i.setClipData(ClipData.newRawUri(null, uri));
    runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
  }
  private void back() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { back(); }
  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code == PICK && picking != null) { picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data)); picking = null; }
    if (code == SHOOT && picking != null) {
      picking.onReceiveValue(result == RESULT_OK && PhotoProvider.file(this).length() > 0 ? new Uri[] { PhotoProvider.PHOTO } : null);
      picking = null;
    }
  }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
