package com.microdrama.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PluginCall;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import java.util.Collections;
import java.util.List;
import org.json.JSONObject;

@CapacitorPlugin(name = "CustomAdMob")
class CustomAdMobPlugin extends Plugin {
    @PluginMethod
    public void showBanner(PluginCall call) {
        String adId = call.getString("adId", "ca-app-pub-2935147329387039/7747965751");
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
    private boolean bannerShouldBeVisible = false;
    private BillingClient billingClient;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CustomAdMobPlugin.class);
        super.onCreate(savedInstanceState);
        applyDarkSystemBars();
        MobileAds.initialize(this, initializationStatus -> {});
        initPlayBilling();
        
        // mendaftarkan Javascript Interface 'Android' ke WebView Capacitor
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(this, "Android");
            bridge.getWebView().addJavascriptInterface(this, "AndroidHost");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        applyDarkSystemBars();
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(this, "Android");
            bridge.getWebView().addJavascriptInterface(this, "AndroidHost");
        }
        checkPendingPlayPurchases();
    }

    @Override
    public void onDestroy() {
        if (billingClient != null) {
            billingClient.endConnection();
        }
        super.onDestroy();
    }

    // Kunci warna status bar atas & navigation bar bawah tetap hitam (#09090B) di semua HP (Light/Dark mode)
    private void applyDarkSystemBars() {
        try {
            Window window = getWindow();
            if (window == null) return;
            int darkBg = Color.parseColor("#09090B");
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
            window.setStatusBarColor(darkBg);
            window.setNavigationBarColor(darkBg);
            View decorView = window.getDecorView();
            if (decorView != null) {
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(false);
                    controller.setAppearanceLightNavigationBars(false);
                }
            }
        } catch (Exception ignored) {
        }
    }

    // ---- GOOGLE PLAY BILLING v7 (VIP IN-APP PURCHASES) ----
    private void initPlayBilling() {
        if (billingClient != null) return;
        billingClient = BillingClient.newBuilder(this)
            .setListener(this::handlePurchasesUpdated)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
            )
            .enableAutoServiceReconnection()
            .build();
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult billingResult) {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    checkPendingPlayPurchases();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Reconnects lazily when buyPlayProduct is called
            }
        });
    }

    private void checkPendingPlayPurchases() {
        if (billingClient == null || !billingClient.isReady()) return;
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                for (Purchase purchase : purchases) {
                    if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        consumeAndNotifyPurchase(purchase);
                    }
                }
            }
        });
    }

    @JavascriptInterface
    public boolean isPlayBillingAvailable() {
        return true;
    }

    @JavascriptInterface
    public void buyPlayProduct(final String productId) {
        if (productId == null || productId.trim().isEmpty()) {
            notifyJsBillingError("INVALID_ID", "ID produk VIP tidak valid.");
            return;
        }
        runOnUiThread(() -> {
            if (billingClient == null) {
                initPlayBilling();
            }
            if (billingClient.isReady()) {
                launchProductPurchase(productId.trim());
            } else {
                billingClient.startConnection(new BillingClientStateListener() {
                    @Override
                    public void onBillingSetupFinished(BillingResult billingResult) {
                        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                            launchProductPurchase(productId.trim());
                        } else {
                            notifyJsBillingError(
                                String.valueOf(billingResult.getResponseCode()),
                                "Google Play Billing belum siap: " + billingResult.getDebugMessage()
                            );
                        }
                    }

                    @Override
                    public void onBillingServiceDisconnected() {
                        notifyJsBillingError("DISCONNECTED", "Koneksi ke Google Play terputus. Coba lagi.");
                    }
                });
            }
        });
    }

    private void launchProductPurchase(final String productId) {
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(product))
            .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, queryProductDetailsResult) -> {
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                notifyJsBillingError(
                    String.valueOf(billingResult.getResponseCode()),
                    "Gagal memuat produk Google Play: " + billingResult.getDebugMessage()
                );
                return;
            }
            List<ProductDetails> productDetailsList = queryProductDetailsResult != null
                ? queryProductDetailsResult.getProductDetailsList() : null;
            if (productDetailsList == null || productDetailsList.isEmpty()) {
                notifyJsBillingError(
                    "NOT_FOUND",
                    "Produk VIP (" + productId + ") belum aktif di Google Play Store."
                );
                return;
            }
            ProductDetails details = productDetailsList.get(0);
            BillingFlowParams.ProductDetailsParams productDetailsParams =
                BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details)
                    .build();
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(productDetailsParams))
                .build();
            runOnUiThread(() -> {
                BillingResult launchResult = billingClient.launchBillingFlow(MainActivity.this, flowParams);
                if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    notifyJsBillingError(
                        String.valueOf(launchResult.getResponseCode()),
                        "Gagal membuka pembayaran Google Play: " + launchResult.getDebugMessage()
                    );
                }
            });
        });
    }

    private void handlePurchasesUpdated(BillingResult billingResult, List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase purchase : purchases) {
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    consumeAndNotifyPurchase(purchase);
                } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    notifyJsBillingError("PENDING", "Pembayaran sedang menunggu konfirmasi Google Play.");
                }
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            notifyJsBillingError("CANCELLED", "Pembayaran dibatalkan.");
        } else {
            notifyJsBillingError(String.valueOf(code), "Pembayaran gagal: " + billingResult.getDebugMessage());
        }
    }

    private void consumeAndNotifyPurchase(final Purchase purchase) {
        ConsumeParams consumeParams = ConsumeParams.newBuilder()
            .setPurchaseToken(purchase.getPurchaseToken())
            .build();
        billingClient.consumeAsync(consumeParams, (billingResult, purchaseToken) -> {
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                String prodId = (purchase.getProducts() != null && !purchase.getProducts().isEmpty())
                    ? purchase.getProducts().get(0) : "";
                String orderId = purchase.getOrderId() != null ? purchase.getOrderId() : "";
                notifyJsBillingSuccess(prodId, purchaseToken, orderId);
            } else {
                notifyJsBillingError(
                    String.valueOf(billingResult.getResponseCode()),
                    "Gagal memverifikasi transaksi Google Play."
                );
            }
        });
    }

    private void notifyJsBillingSuccess(String productId, String purchaseToken, String orderId) {
        final String js = "if (typeof window.__onPlayBillingSuccess === 'function') { window.__onPlayBillingSuccess("
            + JSONObject.quote(productId) + ", "
            + JSONObject.quote(purchaseToken) + ", "
            + JSONObject.quote(orderId) + "); }";
        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private void notifyJsBillingError(String code, String message) {
        final String js = "if (typeof window.__onPlayBillingError === 'function') { window.__onPlayBillingError("
            + JSONObject.quote(code) + ", "
            + JSONObject.quote(message) + "); }";
        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    // ---- FUNGSI PEMANGGIL BANNER ADMOB DARI JAVASCRIPT ----
    @JavascriptInterface
    public void showBannerAd(final String adUnitId) {
        bannerShouldBeVisible = true;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!bannerShouldBeVisible) return;
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript("console.log('Java: showBannerAd called');", null);
                    }
                    if (mAdView == null) {
                        mAdView = new AdView(MainActivity.this);
                        mAdView.setAdSize(com.google.android.gms.ads.AdSize.LARGE_BANNER);
                        
                        String finalAdUnitId = adUnitId;
                        if (finalAdUnitId == null || finalAdUnitId.trim().isEmpty()) {
                            finalAdUnitId = "ca-app-pub-2935147329387039/7747965751";
                        }
                        mAdView.setAdUnitId(finalAdUnitId);
                        
                        mAdView.setAdListener(new com.google.android.gms.ads.AdListener() {
                            @Override
                            public void onAdFailedToLoad(com.google.android.gms.ads.LoadAdError adError) {
                                android.util.Log.w("CustomAdMob", "AdMob Failed: " + adError.getMessage());
                            }
                            @Override
                            public void onAdLoaded() {
                                android.util.Log.d("CustomAdMob", "AdMob Loaded Successfully");
                                if (mAdView != null) {
                                    mAdView.setVisibility(bannerShouldBeVisible ? View.VISIBLE : View.GONE);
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
                        
                        mAdView.setVisibility(bannerShouldBeVisible ? View.VISIBLE : View.GONE);
                        mAdView.bringToFront();
                        AdRequest adRequest = new AdRequest.Builder().build();
                        mAdView.loadAd(adRequest);
                    } else {
                        mAdView.setVisibility(bannerShouldBeVisible ? View.VISIBLE : View.GONE);
                        mAdView.setZ(100f);
                        mAdView.bringToFront();
                    }
                } catch (Exception e) {
                    android.util.Log.e("CustomAdMob", "Native Banner Error", e);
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
        bannerShouldBeVisible = false;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (mAdView != null) {
                        mAdView.setVisibility(View.GONE);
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
