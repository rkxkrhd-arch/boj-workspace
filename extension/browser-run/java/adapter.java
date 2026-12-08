public final class BojBrowserEntry {
    static java.io.InputStream input;

    public static void main(String[] arguments) throws Throwable {
        input = new java.io.ByteArrayInputStream(
            arguments[0].getBytes(java.nio.charset.StandardCharsets.UTF_8)
        );
        Main.main(new String[0]);
    }
}
