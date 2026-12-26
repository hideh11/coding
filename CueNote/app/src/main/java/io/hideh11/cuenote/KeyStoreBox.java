package io.hideh11.cuenote;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;

/** The WebView only learns whether a key is present. */
final class KeyStoreBox {
    private static final String ALIAS = "cuenote.gemini.v1";
    private final SharedPreferences prefs;
    private volatile String session;
    KeyStoreBox(Context context) {
        prefs = context.getSharedPreferences("credentials", Context.MODE_PRIVATE);
    }
    private SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS, null);
        if (!create) throw new IllegalStateException();
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
              .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
              .setKeySize(256).build());
        return kg.generateKey();
    }
    boolean present() { return session != null || prefs.contains("data"); }
    boolean saved() { return prefs.contains("data"); }
    synchronized void put(String value, boolean persist) throws Exception {
        if (!persist) {
            prefs.edit().clear().apply();
            session = value;
            return;
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key(true));
        byte[] data = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
        prefs.edit().putString("data", Base64.encodeToString(data, Base64.NO_WRAP))
             .putString("iv",Base64.encodeToString(c.getIV(), Base64.NO_WRAP)).apply();
        session = null;
    }
    synchronized String get() throws Exception {
        if (session != null) return session;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""), Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(prefs.getString("data",""),Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }
}
