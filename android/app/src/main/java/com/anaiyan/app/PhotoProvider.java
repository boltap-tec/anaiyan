package com.anaiyan.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/** Lends the camera app one private file to write into, and WhatsApp the pictures being shared, so no camera or storage permission is needed. */
public class PhotoProvider extends ContentProvider {
  static final Uri PHOTO = Uri.parse("content://com.anaiyan.app.photo/photo.jpg");
  static File file(Context c) { return new File(c.getCacheDir(), "photo.jpg"); }
  /** Keeps a picture to share under a new name, and clears those older than a day. */
  static Uri save(Context c, byte[] jpg) throws IOException {
    long now = System.currentTimeMillis();
    File[] old = c.getCacheDir().listFiles((dir, name) -> name.matches("share-\\d+\\.jpg"));
    if (old != null) for (File f : old) if (now - f.lastModified() > 86400000L) f.delete();
    String name = "share-" + now + ".jpg";
    try (FileOutputStream out = new FileOutputStream(new File(c.getCacheDir(), name))) { out.write(jpg); }
    return Uri.parse("content://com.anaiyan.app.photo/" + name);
  }
  private boolean shared(Uri u) { return u.getLastPathSegment() != null && u.getLastPathSegment().matches("share-\\d+\\.jpg"); }
  private File find(Uri u) { return shared(u) ? new File(getContext().getCacheDir(), u.getLastPathSegment()) : file(getContext()); }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/jpeg"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    if (!PHOTO.equals(u) && !shared(u)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(find(u), shared(u) ? ParcelFileDescriptor.MODE_READ_ONLY : ParcelFileDescriptor.parseMode(mode));
  }
  @Override public Cursor query(Uri u, String[] cols, String where, String[] args, String order) {
    if (cols == null) cols = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    MatrixCursor c = new MatrixCursor(cols, 1);
    Object[] row = new Object[cols.length];
    for (int i = 0; i < cols.length; i++)
      row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? find(u).getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) find(u).length() : null;
    c.addRow(row);
    return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int update(Uri u, ContentValues v, String where, String[] args) { return 0; }
  @Override public int delete(Uri u, String where, String[] args) { return 0; }
}
