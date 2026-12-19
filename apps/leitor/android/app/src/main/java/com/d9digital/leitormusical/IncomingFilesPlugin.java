package com.d9digital.leitormusical;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Parcelable;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Arquivos que outros apps mandam por "Compartilhar com" ou "Abrir com". */
@CapacitorPlugin(name = "IncomingFiles")
public class IncomingFilesPlugin extends Plugin {

    private static final String FOLDER = "recebidos";

    private final List<Uri> pending = new ArrayList<>();

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        // Reaberto pela lista de apps recentes: o Android repete o pedido antigo.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return;
        }
        List<Uri> received = readUris(intent);
        if (received.isEmpty()) {
            return;
        }
        synchronized (pending) {
            pending.addAll(received);
        }
        notifyListeners("received", new JSObject());
    }

    @PluginMethod
    public void take(PluginCall call) {
        List<Uri> uris;
        synchronized (pending) {
            uris = new ArrayList<>(pending);
            pending.clear();
        }
        JSArray files = new JSArray();
        int failed = 0;
        for (Uri uri : uris) {
            try {
                files.put(copy(uri));
            } catch (IOException | RuntimeException error) {
                Logger.error("IncomingFiles", "Falha ao copiar o arquivo recebido", error);
                failed++;
            }
        }
        JSObject result = new JSObject();
        result.put("files", files);
        result.put("failed", failed);
        call.resolve(result);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        File[] copies = folder().listFiles();
        if (copies != null) {
            for (File copy : copies) {
                copy.delete();
            }
        }
        call.resolve();
    }

    private File folder() {
        return new File(getContext().getCacheDir(), FOLDER);
    }

    private static List<Uri> readUris(Intent intent) {
        List<Uri> uris = new ArrayList<>();
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            add(uris, intent.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            add(uris, readStream(intent));
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            List<Uri> streams = readStreams(intent);
            if (streams != null) {
                for (Uri uri : streams) {
                    add(uris, uri);
                }
            }
        }
        return uris;
    }

    /** Só aceita arquivos oferecidos por outro app, nunca um caminho do disco. */
    private static void add(List<Uri> uris, Uri uri) {
        if (uri != null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            uris.add(uri);
        }
    }

    @SuppressWarnings("deprecation")
    private static Uri readStream(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        Parcelable value = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        return value instanceof Uri ? (Uri) value : null;
    }

    @SuppressWarnings("deprecation")
    private static List<Uri> readStreams(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private JSObject copy(Uri uri) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        File folder = folder();
        if (!folder.exists() && !folder.mkdirs()) {
            throw new IOException("mkdir_failed");
        }
        // O nome que vem de fora nunca vira caminho.
        File target = new File(folder, UUID.randomUUID().toString());
        try (InputStream input = resolver.openInputStream(uri); OutputStream output = new FileOutputStream(target)) {
            if (input == null) {
                throw new IOException("open_failed");
            }
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
        } catch (IOException | RuntimeException error) {
            target.delete();
            throw error;
        }
        String mimeType = resolver.getType(uri);
        JSObject file = new JSObject();
        file.put("name", displayName(resolver, uri));
        file.put("mimeType", mimeType == null ? "" : mimeType);
        file.put("uri", Uri.fromFile(target).toString());
        return file;
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) {
                return cursor.getString(0);
            }
        } catch (RuntimeException ignored) {
            // Alguns apps não informam o nome.
        }
        String last = uri.getLastPathSegment();
        return last == null ? "arquivo" : last;
    }
}
