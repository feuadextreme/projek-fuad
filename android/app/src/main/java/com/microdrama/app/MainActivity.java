package com.microdrama.app;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PluginCall;

@CapacitorPlugin(name = "CustomAdMob")
class CustomAdMobPlugin extends Plugin {
    @PluginMethod
    public void showBanner(PluginCall call) {
        String adId = call.getString("adId", "ca-app-pub-3940256099942544/6300978111");
        ((MainActivity) getActivity()).showBannerAd(adId);
        call.resolve();
    }
    
    @PluginMethod
    public void hideBanner(PluginCall call) {
        ((MainActivity) getActivity()).hideBannerAd();
        call.resolve();
    }
}

public class MainActivity extends BridgeActivity {

    private AdView mAdView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CustomAdMobPlugin.class);
        super.onCreate(savedInstanceState);
        MobileAds.initialize(this, initializationStatus -> {});
        
        // mendaftarkan Javascript Interface 'Android' ke WebView Capacitor
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(this, "Android");
            bridge.getWebView().addJavascriptInterface(this, "AndroidHost");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(this, "Android");
            bridge.getWebView().addJavascriptInterface(this, "AndroidHost");
        }
    }

    // ---- FUNGSI PEMANGGIL BANNER ADMOB DARI JAVASCRIPT ----
    @JavascriptInterface
    public void showBannerAd(final String adUnitId) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript("console.log('Java: showBannerAd called');", null);
                    }
                    if (mAdView == null) {
                        mAdView = new AdView(MainActivity.this);
                        mAdView.setAdSize(com.google.android.gms.ads.AdSize.LARGE_BANNER);
                        
                        String finalAdUnitId = adUnitId;
                        if (finalAdUnitId == null || finalAdUnitId.trim().isEmpty()) {
                            finalAdUnitId = "ca-app-pub-3940256099942544/6300978111";
                        }
                        mAdView.setAdUnitId(finalAdUnitId);
                        
                        mAdView.setAdListener(new com.google.android.gms.ads.AdListener() {
                            @Override
                            public void onAdFailedToLoad(com.google.android.gms.ads.LoadAdError adError) {
                                if (bridge != null && bridge.getWebView() != null) {
                                    bridge.getWebView().evaluateJavascript("alert('AdMob Error: " + adError.getMessage() + "');", null);
                                }
                            }
                            @Override
                            public void onAdLoaded() {
                                if (bridge != null && bridge.getWebView() != null) {
                                    bridge.getWebView().evaluateJavascript("alert('AdMob Loaded Successfully!');", null);
                                }
                            }
                        });
                        
                        android.widget.FrameLayout.LayoutParams params = new android.widget.FrameLayout.LayoutParams(
                            android.widget.FrameLayout.LayoutParams.WRAP_CONTENT,
                            android.widget.FrameLayout.LayoutParams.WRAP_CONTENT,
                            android.view.Gravity.BOTTOM | android.view.Gravity.CENTER_HORIZONTAL
                        );
                        
                        addContentView(mAdView, params);
                        
                        mAdView.setZ(100f);
                        mAdView.setElevation(100f);
                        
                        mAdView.setVisibility(View.VISIBLE);
                        mAdView.bringToFront();
                        AdRequest adRequest = new AdRequest.Builder().build();
                        mAdView.loadAd(adRequest);
                    } else {
                        mAdView.setVisibility(View.VISIBLE);
                        mAdView.setZ(100f);
                        mAdView.bringToFront();
                    }
                } catch (Exception e) {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript("alert('Native Error: " + e.getMessage() + "');", null);
                    }
                    e.printStackTrace();
                }
            }
        });
    }

    @JavascriptInterface
    public void showAdmobBanner(final String adUnitId) {
        showBannerAd(adUnitId);
    }

    @JavascriptInterface
    public void hideBannerAd() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (mAdView != null) {
                        mAdView.setVisibility(View.INVISIBLE);
                    }
                } catch (Exception e) {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript("console.log('Hide Error: " + e.getMessage() + "');", null);
                    }
                    e.printStackTrace();
                }
            }
        });
    }

    @JavascriptInterface
    public void hideAdmobBanner() {
        hideBannerAd();
    }

    // ---- LOGIKA ONBACKPRESSED (BAWAAN KODE ANDA) ----
    @Override
    public void onBackPressed() {
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().evaluateJavascript(
                "(function() { " +
                "  if (typeof handleAppBackNavigation === 'function') { " +
                "    return handleAppBackNavigation(); " +
                "  } " +
                "  return false; " +
                "})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String result) {
                        if (!"true".equals(result)) {
                            MainActivity.super.onBackPressed();
                        }
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }
}
