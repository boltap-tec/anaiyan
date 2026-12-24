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

/** Lends the camera app one private file to write the photo into, so no camera or storage permission is needed. */
public class PhotoProvider extends ContentProvider {
  static final Uri PHOTO = Uri.parse("content://com.anaiyan.app.photo/photo.jpg");
  static File file(Context c) { return new File(c.getCacheDir(), "photo.jpg"); }
  private void check(Uri u) throws FileNotFoundException { if (!PHOTO.equals(u)) throw new FileNotFoundException(); }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/jpeg"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    check(u);
    return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.parseMode(mode));
  }
  @Override public Cursor query(Uri u, String[] cols, String where, String[] args, String order) {
    if (cols == null) cols = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    MatrixCursor c = new MatrixCursor(cols, 1);
    Object[] row = new Object[cols.length];
    for (int i = 0; i < cols.length; i++)
      row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? "photo.jpg" : OpenableColumns.SIZE.equals(cols[i]) ? (Object) file(getContext()).length() : null;
    c.addRow(row);
    return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int update(Uri u, ContentValues v, String where, String[] args) { return 0; }
  @Override public int delete(Uri u, String where, String[] args) { return 0; }
}
