package app.turncoach;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import java.util.Arrays;

/** Run on an Android runtime or with Intent, ClipData and Uri JVM test doubles. */
public final class ImagePickerTest {
  private static final Uri A = Uri.parse("content://test.invalid/a");
  private static final Uri B = Uri.parse("content://test.invalid/b");
  private static final Uri C = Uri.parse("content://test.invalid/c");
  private static final Uri FILE = Uri.parse("file:///test.invalid/a");

  private static Intent result(Uri data, Uri... clips) {
    Intent intent = new Intent().setData(data);
    if (clips.length > 0) {
      ClipData clip = ClipData.newRawUri("image", clips[0]);
      for (int i = 1; i < clips.length; i++) clip.addItem(new ClipData.Item(clips[i]));
      intent.setClipData(clip);
    }
    return intent;
  }

  private static void expect(boolean multiple, Intent result, Uri... expected) {
    Uri[] actual = MainActivity.selectedPictures(result, multiple);
    if (!Arrays.equals(actual, expected.length == 0 ? null : expected))
      throw new AssertionError("Unexpected image result " + Arrays.toString(actual));
  }

  public static void main(String[] args) {
    expect(false, null);
    expect(true, result(null));
    expect(false, result(A), A);
    expect(false, result(null, B), B);
    expect(false, result(A, A), A);
    expect(false, result(null, A, B));
    expect(true, result(A), A);
    expect(true, result(null, B, A), B, A);
    expect(true, result(A, A, B), A, B);
    expect(true, result(B, A, B), A, B);
    expect(true, result(A, A, A), A);
    expect(true, result(null, A, B, C));
    expect(true, result(C, A, B));
    expect(true, result(FILE));
    expect(true, result(null, A, FILE));
    expect(true, result(Uri.parse("content:///invalid")));
    Intent text = result(A);
    text.setClipData(ClipData.newPlainText("not a photo", "text"));
    expect(true, text);
    System.out.println("Single and multiple document selections passed");
  }
}
