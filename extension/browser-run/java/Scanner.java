import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.NoSuchElementException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class Scanner implements AutoCloseable {
    private final String text;
    private int position;
    private int radix = 10;
    private Pattern delimiter;
    private boolean closed;

    Scanner(InputStream input) { this(input, StandardCharsets.UTF_8); }
    Scanner(InputStream input, String charset) { this(input, Charset.forName(charset)); }
    Scanner(InputStream input, Charset charset) { this(new InputStreamReader(input, charset)); }
    Scanner(String input) { text = input; }
    Scanner(Reader reader) {
        StringBuilder buffer = new StringBuilder();
        char[] chunk = new char[4096];
        try {
            int length;
            while ((length = reader.read(chunk)) != -1) buffer.append(chunk, 0, length);
        } catch (IOException error) {
            throw new IllegalStateException(error);
        }
        text = buffer.toString();
    }

    private void requireOpen() {
        if (closed) throw new IllegalStateException("Scanner closed");
    }

    private int delimiterEnd(int start) {
        if (delimiter == null) {
            int end = start;
            while (end < text.length() && Character.isWhitespace(text.charAt(end))) end++;
            return end;
        }
        Matcher match = delimiter.matcher(text).region(start, text.length());
        return match.lookingAt() ? match.end() : start;
    }

    private int tokenEnd(int start) {
        if (delimiter == null) {
            int end = start;
            while (end < text.length() && !Character.isWhitespace(text.charAt(end))) end++;
            return end;
        }
        Matcher match = delimiter.matcher(text);
        return match.find(Math.min(start + 1, text.length())) ? match.start() : text.length();
    }

    private String token(boolean consume) {
        requireOpen();
        int start = delimiterEnd(position);
        if (start >= text.length()) throw new NoSuchElementException();
        int end = tokenEnd(start);
        if (consume) position = end;
        return text.substring(start, end);
    }

    private <T> T readNumber(java.util.function.Function<String, T> parser, boolean consume) {
        T result;
        try {
            result = parser.apply(token(false));
        } catch (NumberFormatException error) {
            throw new InputMismatchException();
        }
        if (consume) token(true);
        return result;
    }

    private boolean hasNumber(java.util.function.Function<String, ?> parser) {
        try {
            readNumber(parser, false);
            return true;
        } catch (NoSuchElementException error) {
            return false;
        }
    }

    public boolean hasNext() { requireOpen(); return delimiterEnd(position) < text.length(); }
    public String next() { return token(true); }
    public boolean hasNextLine() { requireOpen(); return position < text.length(); }
    public String nextLine() {
        if (!hasNextLine()) throw new NoSuchElementException();
        int start = position;
        while (position < text.length()) {
            char c = text.charAt(position++);
            if (c == '\r' || c == '\n') {
                int end = position - 1;
                if (c == '\r' && position < text.length() && text.charAt(position) == '\n') position++;
                return text.substring(start, end);
            }
        }
        return text.substring(start);
    }

    public Scanner useDelimiter(String pattern) { return useDelimiter(Pattern.compile(pattern)); }
    public Scanner useDelimiter(Pattern pattern) { delimiter = pattern; return this; }
    public Scanner useRadix(int value) {
        if (value < Character.MIN_RADIX || value > Character.MAX_RADIX) throw new IllegalArgumentException();
        radix = value;
        return this;
    }
    public int radix() { return radix; }
    public int nextInt() { return nextInt(radix); }
    public int nextInt(int base) { return readNumber(s -> Integer.parseInt(s, base), true); }
    public long nextLong() { return nextLong(radix); }
    public long nextLong(int base) { return readNumber(s -> Long.parseLong(s, base), true); }
    public double nextDouble() { return readNumber(Double::parseDouble, true); }
    public float nextFloat() { return readNumber(Float::parseFloat, true); }
    public short nextShort() { return readNumber(s -> Short.parseShort(s, radix), true); }
    public byte nextByte() { return readNumber(s -> Byte.parseByte(s, radix), true); }
    public BigInteger nextBigInteger() { return readNumber(s -> new BigInteger(s, radix), true); }
    public BigDecimal nextBigDecimal() { return readNumber(BigDecimal::new, true); }

    public boolean hasNextInt() { return hasNextInt(radix); }
    public boolean hasNextInt(int base) { return hasNumber(s -> Integer.parseInt(s, base)); }
    public boolean hasNextLong() { return hasNextLong(radix); }
    public boolean hasNextLong(int base) { return hasNumber(s -> Long.parseLong(s, base)); }
    public boolean hasNextDouble() { return hasNumber(Double::parseDouble); }
    public boolean hasNextFloat() { return hasNumber(Float::parseFloat); }
    public void close() { closed = true; }
}

final class InputMismatchException extends NoSuchElementException {}
