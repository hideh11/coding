package app.turncoach;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;

/** JVM check of the exact byte limit used for the Android document stream. */
public final class PolicyFilesTest {
  public static void main(String[] args) throws IOException {
    for (int size : new int[] {0, 1, 8191, 8192, 8193, 262143, 262144, 262145, 500000}) {
      byte[] source = new byte[size];
      Arrays.fill(source, (byte) 253);
      ByteArrayInputStream in = new ByteArrayInputStream(source);
      try {
        byte[] out = PolicyFiles.readBounded(in);
        if (size > 262144 || !Arrays.equals(out, source)) throw new AssertionError(size);
      } catch (IOException e) {
        if (size <= 262144 || size - in.available() != 262145) throw e;
      }
    }
    try {
      PolicyFiles.readBounded(
          new InputStream() {
            @Override
            public int read() throws IOException {
              throw new IOException("interrupted");
            }
          });
      throw new AssertionError("Truncated input accepted");
    } catch (IOException expected) {
      System.out.println("Document stream boundary and interrupted source passed");
    }
  }
}
