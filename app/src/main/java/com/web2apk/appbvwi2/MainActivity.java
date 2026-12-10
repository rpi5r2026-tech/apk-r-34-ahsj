package com.web2apk.appbvwi2;
import android.app.Activity;import android.os.Bundle;import android.graphics.Bitmap;
import android.view.*;import android.webkit.*;import android.widget.*;
public class MainActivity extends Activity{
  WebView w;View cv;WebChromeClient.CustomViewCallback cb;FrameLayout root;ProgressBar pb;float y0;
  @Override protected void onCreate(Bundle b){
    super.onCreate(b);
    if(false)getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,WindowManager.LayoutParams.FLAG_FULLSCREEN);
    root=new FrameLayout(this);w=new WebView(this);root.addView(w);
    pb=new ProgressBar(this);root.addView(pb,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
    setContentView(root);
    WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);s.setAllowFileAccess(true);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
    w.setWebViewClient(new WebViewClient(){
      @Override public void onPageStarted(WebView v,String u,Bitmap f){pb.setVisibility(View.VISIBLE);}
      @Override public void onPageFinished(WebView v,String u){pb.setVisibility(View.GONE);}
    });
    w.setWebChromeClient(new WebChromeClient(){
      @Override public void onShowCustomView(View v,CustomViewCallback c){cv=v;cb=c;setContentView(v);}
      @Override public void onHideCustomView(){setContentView(root);if(cb!=null)cb.onCustomViewHidden();cv=null;}
    });
    w.setOnTouchListener((v,e)->{
      if(e.getAction()==MotionEvent.ACTION_DOWN)y0=e.getY();
      if(e.getAction()==MotionEvent.ACTION_UP&&w.getScrollY()==0&&e.getY()-y0>300)w.reload();
      return false;
    });
    w.loadUrl("file:///android_asset/www/index.html");
  }
  @Override public void onBackPressed(){
    if(cv!=null){w.getWebChromeClient().onHideCustomView();}
    else if(w.canGoBack())w.goBack();else super.onBackPressed();
  }
}
