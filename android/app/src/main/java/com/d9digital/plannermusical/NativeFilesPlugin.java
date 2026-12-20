package com.d9digital.plannermusical;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * "Salvar como" e impressão de PDF: o WebView não oferece nenhum dos dois.
 * Só recebe arquivos que o próprio app gravou na pasta de cache.
 */
@CapacitorPlugin(name = "NativeFiles")
public class NativeFilesPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (cacheFile(call) == null) {
            call.reject("invalid_file");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "arquivo"));
        try {
            startActivityForResult(call, intent, "saveResult");
        } catch (ActivityNotFoundException error) {
            call.reject("save_unavailable", error);
        }
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        File source = cacheFile(call);
        if (source == null) {
            call.reject("invalid_file");
            return;
        }
        new Thread(() -> {
            try (
                InputStream input = new FileInputStream(source);
                OutputStream output = getContext().getContentResolver().openOutputStream(target)
            ) {
                if (output == null) {
                    throw new IOException("no_output");
                }
                copy(input, output);
            } catch (IOException | SecurityException error) {
                call.reject("save_failed", error);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }

    @PluginMethod
    public void print(PluginCall call) {
        File source = cacheFile(call);
        if (source == null) {
            call.reject("invalid_file");
            return;
        }
        String name = call.getString("name", "partitura.pdf");
        getActivity().runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (manager == null) {
                call.reject("print_unavailable");
                return;
            }
            manager.print(name, new PdfFileAdapter(source, name), new PrintAttributes.Builder().build());
            call.resolve();
        });
    }

    /** Resolve o caminho recebido e recusa qualquer coisa fora do cache do app. */
    private File cacheFile(PluginCall call) {
        String value = call.getString("uri");
        String path = value == null ? null : Uri.parse(value).getPath();
        if (path == null) {
            return null;
        }
        try {
            File file = new File(path).getCanonicalFile();
            String root = getContext().getCacheDir().getCanonicalPath() + File.separator;
            return file.getPath().startsWith(root) && file.isFile() ? file : null;
        } catch (IOException error) {
            return null;
        }
    }

    private static void copy(InputStream input, OutputStream output) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        int read;
        while ((read = input.read(buffer)) != -1) {
            output.write(buffer, 0, read);
        }
    }

    private static class PdfFileAdapter extends PrintDocumentAdapter {

        private final File source;
        private final String name;

        PdfFileAdapter(File source, String name) {
            this.source = source;
            this.name = name;
        }

        @Override
        public void onLayout(
            PrintAttributes oldAttributes,
            PrintAttributes newAttributes,
            CancellationSignal signal,
            LayoutResultCallback callback,
            Bundle extras
        ) {
            if (signal.isCanceled()) {
                callback.onLayoutCancelled();
                return;
            }
            PrintDocumentInfo info = new PrintDocumentInfo.Builder(name)
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .build();
            callback.onLayoutFinished(info, !newAttributes.equals(oldAttributes));
        }

        @Override
        public void onWrite(
            PageRange[] pages,
            ParcelFileDescriptor destination,
            CancellationSignal signal,
            WriteResultCallback callback
        ) {
            new Thread(() -> {
                try (
                    InputStream input = new FileInputStream(source);
                    OutputStream output = new FileOutputStream(destination.getFileDescriptor())
                ) {
                    copy(input, output);
                } catch (IOException error) {
                    callback.onWriteFailed(error.getMessage());
                    return;
                }
                callback.onWriteFinished(new PageRange[] { PageRange.ALL_PAGES });
            }).start();
        }
    }
}
