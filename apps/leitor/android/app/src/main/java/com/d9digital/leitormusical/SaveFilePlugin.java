package com.d9digital.leitormusical;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** "Salvar em": copia um arquivo temporário do app para onde o usuário escolher. */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (source(call) == null) {
            call.reject("file_not_found");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "arquivo"));
        startActivityForResult(call, intent, "chosen");
    }

    @ActivityCallback
    private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Intent data = result.getData();
        Uri target = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            finish(call, false);
            return;
        }
        // Fora da linha principal: copiar um acervo grande travaria a tela.
        bridge.execute(() -> {
            try {
                copy(source(call), target);
                finish(call, true);
            } catch (IOException | RuntimeException error) {
                Logger.error("SaveFile", "Falha ao salvar o arquivo", error);
                deleteIncomplete(target);
                call.reject("save_failed");
            }
        });
    }

    private static void finish(PluginCall call, boolean saved) {
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
    }

    private static File source(PluginCall call) {
        String uri = call.getString("uri");
        String path = uri == null ? null : Uri.parse(uri).getPath();
        File file = path == null ? null : new File(path);
        return file != null && file.isFile() ? file : null;
    }

    private void copy(File source, Uri target) throws IOException {
        if (source == null) {
            throw new IOException("file_not_found");
        }
        try (
            InputStream input = new FileInputStream(source);
            OutputStream output = getContext().getContentResolver().openOutputStream(target)
        ) {
            if (output == null) {
                throw new IOException("open_failed");
            }
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
        }
    }

    /** Um backup pela metade não pode parecer um backup. */
    private void deleteIncomplete(Uri target) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), target);
        } catch (Exception ignored) {
            // Nem todo lugar deixa apagar.
        }
    }
}
