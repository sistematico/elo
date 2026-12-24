package br.familia.elo;

import android.Manifest;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private static final String SERVER = "https://elo.paxa.dev";
    private WebView web;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> photoCallback;
    private static final int PICK_PHOTO = 2;

    private boolean trusted(Uri url) {
        Uri home = Uri.parse(SERVER);
        return "https".equals(url.getScheme()) && home.getHost().equals(url.getHost())
            && (url.getPort()<0?443:url.getPort()) == (home.getPort()<0?443:home.getPort());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((view,insets)->{
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " EloNative");
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request){
                return !trusted(request.getUrl());
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
                if(request.isForMainFrame() && !isFinishing())
                    new AlertDialog.Builder(MainActivity.this).setMessage("Confira a conexão com o Elo.")
                        .setPositiveButton("Tentar novamente",(dialog,which)->web.loadUrl(SERVER)).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params){
                if(photoCallback!=null || view.getUrl()==null || !trusted(Uri.parse(view.getUrl())))return false;
                Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});
                try{
                    startActivityForResult(picker,PICK_PHOTO);
                    photoCallback=callback;
                    return true;
                }catch(ActivityNotFoundException error){return false;}
            }
            @Override public void onPermissionRequest(PermissionRequest request){
                if(!trusted(request.getOrigin()) || pending!=null){request.deny();return;}
                ArrayList<String> permissions=new ArrayList<>();
                for(String resource:request.getResources()){
                    if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))
                        permissions.add(Manifest.permission.RECORD_AUDIO);
                    else if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))
                        permissions.add(Manifest.permission.CAMERA);
                    else {request.deny();return;}
                }
                pending=request;
                requestPermissions(permissions.toArray(new String[0]),1);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){
                if(pending==request)pending=null;
            }
        });
        web.loadUrl(SERVER);
    }

    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=PICK_PHOTO || photoCallback==null)return;
        Uri photo=result==RESULT_OK && data!=null?data.getData():null;
        boolean valid=photo!=null && "content".equals(photo.getScheme())
            && web.getUrl()!=null && trusted(Uri.parse(web.getUrl()));
        photoCallback.onReceiveValue(valid?new Uri[]{photo}:null);
        photoCallback=null;
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code!=1 || pending==null)return;
        PermissionRequest request=pending;
        pending=null;
        for(int result:results)if(result!=PackageManager.PERMISSION_GRANTED){request.deny();return;}
        if(results.length==request.getResources().length)request.grant(request.getResources());
        else request.deny();
    }

    @Override protected void onPause(){
        CookieManager.getInstance().flush();
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(photoCallback!=null)photoCallback.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
