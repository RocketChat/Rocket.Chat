{{
  const {
    autoEmail,
    autoLink,
    bigEmoji,
    bold,
    code,
    codeLine,
    color,
    emoji,
    emojiUnicode,
    emoticon,
    heading,
    image,
    inlineCode,
    inlineKatex,
    horizontalRule,
    italic,
    katex,
    lineBreak,
    link,
    listItem,
    mentionChannel,
    mentionUser,
    nestedLists,
    orderedList,
    paragraph,
    phoneChecker,
    plain,
    quote,
    reducePlainTexts,
    spoiler,
    spoilerBlock,
    strike,
    table,
    task,
    tasks,
    unorderedList,
    timestamp,
    timestampFromHours,
    timestampFromIsoTime,
  } = require('./utils');

let skipBold = false;
let skipItalic = false;
let skipStrikethrough = false;
let skipReferences = false;
let codeFence = '';
}}

Start
  = @BigEmoji !.
  / (Blocks / Paragraph / EndOfLine { return paragraph([plain('')]); })+

/**
 *
 * Blocks
 *
 */
Blocks
  = Blockquote
  / BlockSpoiler
  / LongCode
  / Code
  / HorizontalRule
  / Table
  / Heading
  / Tasks
  / OrderedList
  / UnorderedList
  / Katex
  / LineBreak

/**
 *
 * Blockquote
 * e.g: > This is a blockquote
 *
 */
Blockquote = b:BlockquoteLine+ { return quote(b); }

BlockquoteLine
  = ">" [ \t]* EndOfLine { return paragraph([plain('')]); }
  / ">" [ \t]* @Paragraph

/**
 * Block Spoiler
 * e.g:
 * ||
 * line one
 * line two
 * ||
 */
BlockSpoiler = "||" EndOfLine first:(&(! "||") @Paragraph) rest:(&(! "||") @Paragraph)* EndOfLine? "||" { return spoilerBlock([first, ...rest]); }

/**
 *
 * Table (GFM)
 * e.g:
 * | Header 1 | Header 2 |
 * | -------- | :------: |
 * | Cell 1   | Cell 2   |
 *
 * v1 requires a leading and trailing pipe on every row. Alignment comes from
 * the delimiter row: `:---` left, `:--:` center, `---:` right, `---` none.
 * A literal pipe inside a cell must be escaped as `\|`.
 */
Table = header:TableRowLine aligns:TableDelimiterRow body:TableRowLine* { return table(header, aligns, body, [range().start, range().end]); }

TableRowLine = "|" cells:(@TableCell "|")+ EndOfLine? { return cells; }

TableCell = items:TableCellItem* { return reducePlainTexts(items); }

TableCellItem
  = "\\|" { return plain('|'); }
  / !"|" !EndOfLine @(InlineItemPattern / Any)

TableDelimiterRow = "|" aligns:(@TableDelimiterCell "|")+ EndOfLine? { return aligns; }

TableDelimiterCell = [ \t]* left:":"? "-"+ right:":"? [ \t]* {
    if (left && right) { return 'center'; }
    if (right) { return 'right'; }
    if (left) { return 'left'; }
    return undefined;
  }

// <t:1630360800:?{format}>
// <t:2025-07-22T10:00:00.000Z?:?{format}>
// <t:2025-07-22T10:00:00:?{format}>
// <t:00:00:?{format}>

TimestampType = "t" / "T" / "d" / "D" / "f" / "F" / "R"

Unixtime = $(Digit |10|)

TimestampHoursMinutesSeconds = hours:$(Digit |2|) ":" minutes:$(Digit |2|) ":" seconds:$(Digit |2|) tz:Timezone? { return timestampFromHours(hours, minutes, seconds, tz); }

TimestampHoursMinutes = hours:$(Digit |2|) ":" minutes:$(Digit |2|) tz:Timezone? { return timestampFromHours(hours, minutes, undefined, tz); }


Timestamp = TimestampHoursMinutesSeconds / TimestampHoursMinutes

Timezone = offset:('+'/'-') tzHour:$(Digit |2|) ":" tzMinute:$(Digit |2|) { return offset + tzHour + ':' + tzMinute; }

ISO8601Date = year:$(Digit |4|) "-" month:$(Digit |2|) "-" day:$(Digit |2|) "T" hours:$(Digit |2|) ":" minutes:$(Digit |2|) ":" seconds:$(Digit |2|) "." milliseconds:$(Digit |3|) tz:Timezone? { return timestampFromIsoTime({ year, month, day, hours, minutes, seconds, milliseconds, timezone: tz }); }

ISO8601DateWithoutMilliseconds = year:$(Digit |4|) "-" month:$(Digit |2|) "-" day:$(Digit |2|) "T" hours:$(Digit |2|) ":" minutes:$(Digit |2|) ":" seconds:$(Digit |2|) tz:Timezone? { return timestampFromIsoTime({ year, month, day, hours, minutes, seconds, timezone: tz }); }


TimestampRules = "<t:" date:(Unixtime / ISO8601Date / ISO8601DateWithoutMilliseconds / Timestamp) ":" format:TimestampType ">" { return timestamp(date, format, [range().start, range().end]); } / "<t:" date:(Unixtime / ISO8601Date / ISO8601DateWithoutMilliseconds / Timestamp) ">" { return timestamp(date, undefined, [range().start, range().end]); }

/**
 *
 * Code Chunk
 * e.g:
 * ```js
 *     console.log('hello world');
 * ```
 */
Code = "```" language:CodeLanguage? EndOfLine lines:CodeLine+ EndOfLine "```" { return code(lines, language); }

CodeLanguage = $[a-zA-Z0-9 \_\-.]+

/**
 * Code fenced by four or more backticks, so it can hold a ``` fence of its own.
 * Only a line with exactly the opening backticks closes it.
 */
LongCode = fence:$("````" "`"*) &{ codeFence = fence; return true; } language:CodeLanguage? EndOfLine lines:LongCodeLine+ LongCodeClose { return code(lines, language); }

LongCodeLine = !LongCodeClose text:$[^\r\n]* EndOfLine { return codeLine(plain(text)); }

LongCodeClose = fence:$"`"+ &{ return fence === codeFence; } [ \t]* &(EndOfLine / !.)

CodeLine
  = chunk:CodeChunk { return codeLine(chunk); }
  / "\n" chunk:CodeChunk { return codeLine(chunk); }
  / "\n" !"```" { return codeLine(plain('')); }

// Charclass avoids per-char lookahead; never consume start of "```".
// Trailing 1-2 backticks before a line end (or EOF) are content, not a fence.
CodeChunkChar = [^\r\n`] / "`" [^`\r\n] / "`" "`" [^`\r\n] / "`" "`" &("\r" / "\n" / !.) / "`" &("\r" / "\n" / !.)
CodeChunk = text:$(CodeChunkChar)+ { return plain(text); }

/**
 *
 * Heading: h1,  h2, h3, h4
 * e.g:
 * # Heading 1
 * ## Heading 2
 * ### Heading 3
 * #### Heading 4
 *
*/
Heading = count:HeadingStart [ \t]+ text:HeadingChunk EndOfLine? { return heading(text, count); }

HeadingStart = value:"#" |1..4| { return value.length; }

HeadingChunk = items:HeadingInlineItem+ { return reducePlainTexts(items); }

HeadingInlineItem = InlineItemPattern / !EndOfLine @Any

/**
 *
 * Tasks
 * e.g:
 * - [x] Task One (checked)
 * - [ ] Task two
 * - [x] Task three (checked)
 *
 */
Tasks = items:Task+ { return tasks(items); }

Task = "- [" flag:TaskFlag "]" [ \t]+ text:Inline nested:NestedLists? { return task(text, flag, nested); }

TaskFlag = "x" { return true; } / " " { return false; }

/**
 *
 * Ordered List
 * e.g:
 *  1. Item One
 *  2. Item Two
 *  3. Item Three
 *
 */
OrderedList = items:OrderedListItem+ { return orderedList(items); }

OrderedListItem = number:Digits "." [ \t]+ text:Inline nested:NestedLists? { return listItem(text, parseInt(number, 10), nested); }

/**
 *
 * Unordered List
 * e.g:
 *  - Item One
 *  - Item Two
 *  * Item Three
 *  * Item Four
 *
 */
UnorderedList = items:(UnorderedListHyphenItem+ / UnorderedListAsteriskItem+) { return unorderedList(items); }

UnorderedListHyphenItem = "-" [ \t]+ text:Inline nested:NestedLists? { return listItem(text, undefined, nested); }

UnorderedListAsteriskItem = "*" [ \t]+ text:UnorderedListItemContent nested:NestedLists? { return listItem(text, undefined, nested); }

UnorderedListItemContent = value:UnorderedListItemContentItem+ !"*" EndOfLine? { return reducePlainTexts(value); }

UnorderedListItemContentItem = InlineItemPattern / !"*" @Any

/**
 *
 * Nested lists
 * Indented list lines right below a list item, of any list kind, e.g:
 *  - Item One
 *    1. Nested One
 *    2. Nested Two
 *       - [ ] Nested Task
 *
 */
NestedLists = lines:NestedListLine+ { return nestedLists(lines); }

NestedListLine = indent:$[ \t]+ line:NestedListLineItem { return { indent, ...line }; }

NestedListLineItem
  = "- [" flag:TaskFlag "]" [ \t]+ text:Inline { return { marker: 'task', item: task(text, flag) }; }
  / number:Digits "." [ \t]+ text:Inline { return { marker: 'ordered', item: listItem(text, parseInt(number, 10)) }; }
  / "-" [ \t]+ text:Inline { return { marker: '-', item: listItem(text) }; }
  / "*" [ \t]+ text:UnorderedListItemContent { return { marker: '*', item: listItem(text) }; }

/**
 *
 * KaTex
 * e.g: \[ KATEX_HERE \] OR $$ KATEX_HERE $$
 * $$x = \begin{cases}
 * a &\text{if } b \\
 * c &\text{if } d
 * \end{cases}$$
 *
 */
Katex = KatexStart content:$([^$\\] / !KatexEnd .)* KatexEnd { return katex(content); }

KatexStart
  = & { return options.katex?.parenthesisSyntax; } "\\["
  / & { return options.katex?.dollarSyntax; } "$$"

KatexEnd
  = & { return options.katex?.parenthesisSyntax; } "\\]"
  / & { return options.katex?.dollarSyntax; } "$$"

KatexInline
  = KatexInlineStart content:$([^$\\\r\n] / !KatexInlineEnd .)* KatexInlineEnd {
      return inlineKatex(content);
    }

KatexInlineStart
  = & { return options.katex?.parenthesisSyntax; } "\\("
  / & { return options.katex?.dollarSyntax; } "$"

KatexInlineEnd
  = & { return options.katex?.parenthesisSyntax; } "\\)"
  / & { return options.katex?.dollarSyntax; } "$"

/**
 *
 * LineBreak
 * e.g: \n
 *
*/
LineBreak = Space* EndOfLine { return lineBreak(); }

/**
 *
 * Horizontal Rule (thematic break)
 * e.g: ---, ----------
 *
 * A line made up of 3+ contiguous dashes, with nothing else on the line
 * (leading/trailing spaces allowed). Only `-` is accepted: CommonMark also
 * allows `*` and `_`, but those collide with emphasis and with censored words
 * (bad-words masks a term as a run of `*`), so a bare `***` / `_______` line
 * stays as text/emphasis instead of turning into a divider.
 *
*/
HorizontalRule = [ \t]* loc:HorizontalRuleMarkers [ \t]* (EndOfLine / !.) { return horizontalRule(loc); }

HorizontalRuleMarkers
  = "-" |3..| { return [range().start, range().end]; }

/**
 *
 * Paragraph
 * e.g: This is a paragraph
*/
Paragraph = value:Inline { return paragraph(value); }

/**
 *
 * Inline
 *
*/
Inline = value:(InlineItemPattern / Any)+ EndOfLine? { return reducePlainTexts(value); }

InlineEmoji = emo:Emoji { return emo; }

InlineEmoticon = emo:Emoticon & (EmoticonNeighbor / InlineItemPattern) { return emo; }

// Match "-" only when "-_-" is followed by more (so "-_-italic" → plain+italic); don't match when "-_-" is the full emoticon
PlainRunBeforeEmoticon = "-" &("_" "-" .) { return plain('-'); }

PlainWordUnderscore = value:$([a-zA-Z0-9]+ [\x5F] [\x5F]?) { return plain(value); }

PlainRun = run:$[^*_~`:\n<\[\]! \t\u00a0()\\|]+ { return plain(run); }

EscapedTimestampRules
  = "\\" "<t:" rawDate:$(Unixtime / ISO8601Date / ISO8601DateWithoutMilliseconds / Timestamp) ":" format:TimestampType ">" {
      return plain(`<t:${rawDate}:${format}>`);
    }
  / "\\" "<t:" rawDate:$(Unixtime / ISO8601Date / ISO8601DateWithoutMilliseconds / Timestamp) ">" {
      return plain(`<t:${rawDate}>`);
    }

// First-character dispatch: skip the full alternative chain by routing
// each character to only the rules that can start with it.
// Every ASCII char that can start an inline rule is dispatched here;
// only non-ASCII (Unicode emoji) falls to the final catch-all.
InlineItemPattern
  = & [ \t\u00a0] @Whitespace
  / & "\\"   @(EscapedTimestampRules / KatexInline / Escaped)
  / & "["    @MaybeReferences
  / & "<"    @(TimestampRules / MaybeReferences / InlineEmoticon)
  / & "!"    @Image
  / & "|"    @Spoiler
  / & "@"    @UserMentionDirect
  / & "`"    @InlineCode
  / & "+"    @(AutolinkedPhone / AutolinkedEmail / PlainRun)
  / & "$"    @KatexInline
  / & ":"    @(InlineEmoji / InlineEmoticon / ChannelMention)
  / & "*"    @(EmphasisWithWhitespace / Emphasis / InlineEmoticon)
  / & "~"    @(EmphasisWithWhitespace / Emphasis)
  / & "-"    @(PlainRunBeforeEmoticon / InlineEmoticon)
  / & ("_" [ \t ]) @(PlainUnderscoreThenDomain / EmphasisWithWhitespace / Emphasis)
  / & "_"    @(PlainUnderscoreThenDomain / Emphasis)
  / & "#"    @(ChannelMention / InlineEmoticon)
  / & ";"    @(InlineEmoticon / PlainRun)
  / & "="    @(InlineEmoticon / PlainRun)
  / & ">"    @(InlineEmoticon / PlainRun)
  / & "'"    @(InlineEmoticon / PlainRun)
  / & "%"    @(InlineEmoticon / PlainRun)
  / & "("    @InlineEmoticon
  / & [BDOX] @InlineItemAlphaOrEmoticon
  / & [bdox] @InlineItemAlphaPath
  / & [08]       @InlineItemAlphaOrEmoticon
  / & "c"        @InlineItemAlphaOrColor
  / & [a-zA-Z1-79]  @InlineItemAlphaPath
  / InlineItemNonAlphaSlowPath

// Letters/digits: email, URL, channel(text#), then plain
// Emphasis removed: alpha can't start ** ~~ or _x_ (underscore dispatched separately)
InlineItemAlphaPath
  = AutolinkedEmail
  / AutolinkedURL
  / ChannelMention
  / PlainWordUnderscore
  / PlainRun

// Alpha chars that can also start emoticons (B D O X 0 8 b d o x)
InlineItemAlphaOrEmoticon
  = AutolinkedEmail
  / AutolinkedURL
  / PlainWordUnderscore
  / InlineEmoticon
  / ChannelMention
  / PlainRun

// 'c' can start "color:#..."
InlineItemAlphaOrColor
  = Color
  / InlineItemAlphaPath

// Remaining: non-ASCII, rare punct not dispatched above
InlineItemNonAlphaSlowPath
  = AutolinkedEmail
  / AutolinkedURL
  / InlineEmoji
  / PlainRun

/**
 *
 * Spoiler
 * e.g: ||spoiler||, ||spoiler **bold**||
 *
 */
Spoiler = "||" text:SpoilerContentItems "||" { return spoiler(text); }

SpoilerContentItems = text:SpoilerContentItem+ { return reducePlainTexts(text); }

// Ensure we consume at least one character and do not accidentally match the closing "||"
SpoilerContentItem = !"||" @InlineItemPattern / !"||" @Any

/**
 *
 * URL
 * e.g:
 * Reference: [Rocket.Chat Website](https://rocket.chat), [](https://rocket.chat), <rocket.chat|Rocket.Chat Website>
 * Image: ![](https://rocket.chat/logo.png)
 *
 */
References
  = "[" title:LinkTitle* "](" href:MarkdownLinkRef ")" { return title.length ? link(href, reducePlainTexts(title)) : link(href); }
  / "<" href:LinkRef "|" title:LinkTitle2 ">" { return link(href, [plain(title)]); }

// Fast-path: bulk consume chars that can't start ]( or ] [ and aren't emphasis markers
// Uses LinkTitleEmphasis so that italic rules cannot consume ]( (the link title terminator)
LinkTitle
  = (Whitespace / LinkTitleEmphasis)
  / anyTitle:$[^\]()*_~ \t\r\n]+ { return plain(anyTitle) }
  / anyTitle:$(!("](" .) !("] [" [^\]]* "](") .) { return plain(anyTitle) }

// Link-title variant of Emphasis: uses LinkTitleMaybeItalic whose italic rules
// exclude ] from plain-run matching so they cannot consume the ]( terminator
LinkTitleEmphasis = MaybeBold / LinkTitleMaybeItalic / MaybeStrikethrough

LinkTitleMaybeItalic
  = & { if (skipItalic) { return false; } skipItalic = true; return true; }
    @( text:LinkTitleItalic { skipItalic = false; return text; }
     / & { skipItalic = false; return false; } BlockedByJavascript )

// Like Italic but ItalicContentItems uses LinkTitleItalicPlainRun / LinkTitleAnyItalic
// which exclude ] so the rules cannot consume ]( that terminates the link title
LinkTitleItalic
   = value:$([a-zA-Z0-9]+ [\x5F] [\x5F]?) { return plain(value); }
  / [\x5F] [\x5F] i:LinkTitleItalicContentItems [\x5F] [\x5F] t:$[a-zA-Z0-9]+ {
      return reducePlainTexts([plain('__'), ...i, plain('__'), plain(t)]);
    }
  / [\x5F] i:LinkTitleItalicContentItems [\x5F] t:$[a-zA-Z]+ {
      return reducePlainTexts([plain('_'), ...i, plain('_'), plain(t)]);
    }
  / [\x5F] [\x5F] @LinkTitleItalicContent [\x5F] [\x5F]
  / [\x5F] @LinkTitleItalicContent [\x5F]

LinkTitleItalicContent = text:LinkTitleItalicContentItems { return italic(text); }

LinkTitleItalicContentItems = text:LinkTitleItalicContentItem+ { return reducePlainTexts(text); }

// Like ItalicContentItem but with ] excluded from plain runs so ]( stops italic matching
LinkTitleItalicContentItem = ItalicContentPreferentialItem / LinkTitleItalicPlainRun / LinkTitleAnyItalic / Line

// ] excluded to prevent italic content from consuming ]( (link title terminator)
LinkTitleItalicPlainRun = run:$[^\x0a\_ *~\]]+ { return plain(run); }
LinkTitleAnyItalic = t:[^\x0a\_ \]] { return plain(t); }

LinkTitle2 = $([\x20-\x3B\x3D\x3F-\x60\x61-\x7B\x7D-\xFF] / NonASCII)+

MarkdownLinkRef = MarkdownLinkURL / MarkdownLinkFilePath / p:Phone { return 'tel:' + p.number; }

// LinkRef is used for non-markdown link contexts (like <url|title> syntax) where parentheses aren't balanced
LinkRef = URL / FilePath / p:Phone { return 'tel:' + p.number; }

FilePath = $(URLScheme URLBody+)

MarkdownLinkFilePath = $(URLScheme MarkdownLinkURLBody+)

// MarkdownLinkURL allows parentheses in URLs when inside markdown link syntax [title](url)
MarkdownLinkURL
  = head:($(URLScheme URLAuthority) / $(URLAuthorityHost)) tail:$(MarkdownLinkURLBody*) { return head + tail; }

MarkdownLinkURLBody
  = (
    !(MarkdownLinkExtra+ (Whitespace / EndOfLine) / Whitespace)
    !")" // Don't consume closing paren
    (AnyText / [*\[\/\]\^_`{}~] / "(" MarkdownLinkURLBodyParen* ")")
  )+

// Match content inside parentheses within URL
MarkdownLinkURLBodyParen = !(Whitespace / EndOfLine / ")") (AnyText / [*\[\/\]\^_`{}~(])

MarkdownLinkExtra = [.,!%*\"':;=]

Image = "![" title:Line? "](" href:MarkdownLinkRef ")" { return title ? image(href, title) : image(href); }

URL
  = head:($(URLScheme URLAuthority) / $(URLAuthorityHost)) tail:$(URLBody*) { return head + tail; }

URLScheme = $([A-Za-z0-9+-] |1..32| ":")

URLBody
  = (
    !(Extra+ (Whitespace / EndOfLine / !.) / Whitespace)
    (AnyText / [*\[\/\]\^_`{}~(])
  )+

URLAuthority = $("//" URLAuthorityUserInfo? URLAuthorityHost)

URLAuthorityUserInfo = $(URLAuthorityUser (":" URLAuthorityPassword)? "@")

URLAuthorityUser = $(AlphaDigit / ![@/] Safe)+

URLAuthorityPassword = $(AlphaDigit / ![@/] Safe)+

URLAuthorityHost = URLAuthorityHostName (":" URLAuthorityPort)?

URLAuthorityHostName
  = DomainName
  / $(Digits |4, "."|) // TODO: IPv4 and IPv6

URLAuthorityPort
  = Digits // TODO: from "0" to "65535"

DomainName
  = "localhost"
  / $(![\x5F] DomainNameLabel ("." DomainChar DomainNameLabel*)+)

DomainNameLabel = $(DomainChar+ ("-" DomainChar+)*)

DomainChar = [a-zA-Z0-9] / !Extra ([\__-] / !Safe) !EndOfLine !Space ![\\/|><%`\[\]] .

/**
 *
 * Phone
 * e.g: 075-63546725
 *
 */
Phone = "+" p:PhoneNumber { return { text: '+' + p.text, number: p.number }; }

PhoneNumber
  = p:PhonePrefix "-" d:Digits {
      return { text: p.text + '-' + d, number: p.number + d };
    }
  / p:PhonePrefix d1:Digits "-" d2:Digits {
      return { text: p.text + d1 + '-' + d2, number: p.number + d1 + d2 };
    }
  / p:PhonePrefix d:Digits {
      return { text: p.text + d, number: p.number + d };
    }
  / d:Digits { return { text: d, number: d }; }

PhonePrefix
  = d:Digits { return { text: d, number: d }; }
  / "(" d:Digits ")" { return { text: '(' + d + ')', number: d }; }

AutolinkedPhone = p:Phone { return phoneChecker(p.text, p.number); }

/**
 *
 * Email
 * e.g: contact@rocket.chat
 *
 */
Email = "mailto:"? @$(LocalPart "@" DomainName)

LocalPart = $(LocalPartChar+ ("." LocalPartChar+)*)

LocalPartChar = AlphaNumericOrMarkChar+ LocalPartSpecialChars*

LocalPartSpecialChars = [!#$%&'*+/=?^_\`{|}~-]

// Guard: only attempt email parse if @ exists ahead
AutolinkedEmail = &("mailto:"? [^ \t\r\n@]+ "@") e:Email { return autoEmail(e); }

/**
 *
 * Auto Link URL
 * e.g: rocket.chat, https://rocket.chat,
 * with customDomains options as intranet: protocol://internaltool.intranet
 *
 */
// _example.com (underscore + domain without closing _) → plain
PlainUnderscoreThenDomain = "_" d:DomainName &(EndOfLine / !. / [^\x5F]) { return plain('_' + d); }

// Guard: only attempt URL parse if :// or . exists ahead within valid scheme/domain chars
AutolinkedURL = &([a-zA-Z0-9+\-]* ("://" / ".")) u:AutoLinkURL { return autoLink(u, options.customDomains); }

AutoLinkURL
  = head:($(URLScheme URLAuthority) / $(URLAuthorityHost)) tail:$(AutoLinkURLBody*) { return head + tail; }

AutoLinkURLBody
  = [^ \t\r\n.,!%~*\"':;()=~]
  / !(Extra* (Whitespace / EndOfLine / !.)) .

/**
 *
 * Emphasis
 *
*/
Emphasis = MaybeBold / MaybeItalic / MaybeStrikethrough

/**
 *
 * Italic, Bold and Strike
 * e.g: __italic__, _italic_, **bold**, __*bold italic*__, ~~strikethrough~~
 *
 */

// Prevent re-entrant emphasis (infinite recursion); reset on backtrack via second branch
BlockedByJavascript = 'unreachable'

MaybeBold
  = & { if (skipBold) { return false; } skipBold = true; return true; }
    @( text:Bold { skipBold = false; return text; }
     / & { skipBold = false; return false; } BlockedByJavascript )

MaybeStrikethrough
  = & { if (skipStrikethrough) { return false; } skipStrikethrough = true; return true; }
    @( text:Strikethrough { skipStrikethrough = false; return text; }
     / & { skipStrikethrough = false; return false; } BlockedByJavascript )

MaybeItalic
  = & { if (skipItalic) { return false; } skipItalic = true; return true; }
    @( text:Italic { skipItalic = false; return text; }
     / & { skipItalic = false; return false; } BlockedByJavascript )

MaybeReferences
  = & { if (skipReferences) { return false; } skipReferences = true; return true; }
    @( text:References { skipReferences = false; return text; }
     / & { skipReferences = false; return false; } BlockedByJavascript )

/* Italic */
Italic
   = value:$([a-zA-Z0-9]+ [\x5F] [\x5F]?) { return plain(value); }
  / [\x5F] [\x5F] i:ItalicContentItems [\x5F] [\x5F] t:$[a-zA-Z0-9]+ {
      return reducePlainTexts([plain('__'), ...i, plain('__'), plain(t)]);
    }
  / [\x5F] i:ItalicContentItems [\x5F] t:$[a-zA-Z]+ {
      return reducePlainTexts([plain('_'), ...i, plain('_'), plain(t)]);
    }
  / [\x5F] [\x5F] @ItalicContent [\x5F] [\x5F]
  / [\x5F] @ItalicContent [\x5F]

ItalicContent = text:ItalicContentItems { return italic(text); }

ItalicContentItems = text:ItalicContentItem+ { return reducePlainTexts(text); }

ItalicContentItem = ItalicContentPreferentialItem / ItalicPlainRun / AnyItalic / Line

ItalicContentPreferentialItem = Whitespace
  / InlineCode
  / TimestampRules
  / MaybeReferences
  / UserMention
  / ChannelMention
  / MaybeBold
  / MaybeStrikethrough
  / ItalicEmoji
  / ItalicEmoticon

ItalicEmoji = emo:Emoji { return emo; }

ItalicEmoticon = emo:Emoticon & (EmoticonNeighbor / ItalicContentPreferentialItem / [\x5F]) { return emo; }

/* Bold */
Bold = [\x2A] [\x2A] @BoldContent [\x2A] [\x2A] / [\x2A] @BoldContent [\x2A]

BoldContent = text:BoldContentItem+ { return bold(reducePlainTexts(text)); }

BoldContentPreferentialItem = Whitespace / InlineCode / TimestampRules / MaybeReferences / UserMention / ChannelMention / MaybeItalic / MaybeStrikethrough / BoldEmoji / BoldEmoticon

BoldContentItem = BoldContentPreferentialItem / BoldPlainRun / AnyBold / Line

BoldEmoji = emo:Emoji { return emo; }

BoldEmoticon = emo:Emoticon & (EmoticonNeighbor / BoldContentPreferentialItem) { return emo; }

/* Strike */
Strikethrough = [\x7E] [\x7E] @StrikethroughContent [\x7E] [\x7E] / [\x7E] @StrikethroughContent [\x7E]

StrikethroughContent = text:(StrikePlainRunFull / EscapedTimestampRules / TimestampRules / Whitespace / InlineCode / MaybeReferences / UserMention / ChannelMention / MaybeItalic / MaybeBold / Emoji / Emoticon / AnyStrike / Line)+ {
      return strike(reducePlainTexts(text));
    }

// Like StrikePlainRun but also excludes chars that start inline rules inside strike
StrikePlainRunFull = run:$[^\x0a\~ *_:`@#\[\]\\<!\x7C\uD83C\uD83D\uD83E\u2300-\u27BF\u2600-\u26FF]+ { return plain(run); }

// Exclude _ and ~ so nested italic/strike can be parsed
BoldPlainRun = run:$[^\x0a\* _~ \u00a0]+ { return plain(run); }
AnyBold = t:[^\x0a\* ] { return plain(t); }

// Exclude * and ~ so nested bold/strike can be parsed
ItalicPlainRun = run:$[^\x0a\_ \u00a0*~]+ { return plain(run); }
AnyItalic = t:[^\x0a\_ ] { return plain(t); }

// Exclude * and _ so nested bold/italic can be parsed
StrikePlainRun = run:$[^\x0a\~ \u00a0*_]+ { return plain(run); }
AnyStrike = t:[^\x0a\~ ] { return plain(t); }

/**
 * Emphasis with only whitespaces return plain text
 * e.g: __ __, _ _, ** **, * *, ** *, ~~ ~~
*/
EmphasisWithWhitespace = AsteriskWithWhitespace / UnderscoreWithWhitespace / TildeWithWhitespace

AsteriskWithWhitespace = a:$"*"+ w:$Space+ b:$"*"+ { return plain(a + w + b); }

UnderscoreWithWhitespace = a:$"_"+ w:$Space+ b:$"_"+ { return plain(a + w + b); }

TildeWithWhitespace = a:$"~"+ w:$Space+ b:$"~"+ { return plain(a + w + b); }


/**
 *
 * Mentions
 * e.g: @user, #channel
 *
*/
// Direct form: starts with @, used by dispatch
UserMentionDirect
  = "@"+ user:$(UTF8NamesValidation ([:@] UTF8NamesValidation)?) & { return !user.endsWith('__'); } {
      return mentionUser(user);
    }

// Full form: includes text@user fallback, used by SlowPath
UserMention
  = t:Text "@"+ user:AlphaNumericChar {
      return reducePlainTexts([t, plain('@' + user)])[0];
    }
  / UserMentionDirect

ChannelMention
  = t:Text "#" channel:AlphaNumericChar {
      return reducePlainTexts([t, plain('#' + channel)])[0];
    }
  / "#" channel:UTF8NamesValidation { return mentionChannel(channel); }

/**
 *
 * EMOJIS
 * e.g:
 * BigEmoji  (min: 1 | max: 3 without text) and ShortCode :smile: :+1: :heart:
 * Unicode: 😀 🚀 🌈
 * Emoticon: :D :P :( :/
 *
 */
BigEmoji = (EndOfLine / Space)* es:(@(Emoji / Emoticon) (EndOfLine / Space)*) |1..3| { return [bigEmoji(es)]; }

Emoji = EmojiShortCode / ch:UnicodeEmoji { return emojiUnicode(ch); }

EmojiShortCode = ":" shortCode:EmojiShortCodeName ":" { return emoji(shortCode); }

EmojiShortCodeName = $[0-9a-zA-Z-_+.]+

/* Emoticons */
Emoticon = & { return options.emoticons; } @EmoticonPattern

EmoticonNeighbor = EndOfLine / Whitespace / [\x2A] / !.

// Emoticon first-char dispatch: group alternatives by starting character
EmoticonPattern
  = & ":"  @EmoticonColon
  / & ";"  @EmoticonSemicolon
  / & "<"  @EmoticonLT
  / & ">"  @EmoticonGT
  / & "="  @EmoticonEquals
  / & "D"  @EmoticonD
  / & "B"  @EmoticonB
  / & "8"  @Emoticon8
  / & "'"  @EmoticonApostrophe
  / & "O"  @EmoticonO
  / & "0"  @EmoticonZero
  / & "*"  @EmoticonAsterisk
  / & "X"  @EmoticonX
  / & "#"  @EmoticonHash
  / & "%"  @EmoticonPercent
  / & "("  @EmoticonParen
  / & "-"  @EmoticonDash
  / & "\\" @EmoticonBackslash

EmoticonLT
  = e:$"</3" { return emoticon(e, 'broken_heart'); }
  / e:$"<3" { return emoticon(e, 'heart'); }

EmoticonColon
  = e:$(":-D" / ":D") { return emoticon(e, 'smiley'); }
  / e:$(":')" / ":'-)") { return emoticon(e, 'joy'); }
  / e:$(":-)" / ":)" / ":]") { return emoticon(e, 'slight_smile'); }
  / e:$(":-*" / ":*" / ":^*") { return emoticon(e, 'kissing_heart'); }
  / e:$(":-P" / ":P" / ":-\u00de" / ":\u00de" / ":-b" / ":b") { return emoticon(e, 'stuck_out_tongue'); }
  / e:$(":-(" / ":(" / ":-[" / ":[") { return emoticon(e, 'disappointed'); }
  / e:$(":-/" / ":-." / ":/" / ":\\" / ":L") { return emoticon(e, 'confused'); }
  / e:$(":'(" / "':-(") { return emoticon(e, 'cry'); }
  / e:$":@" { return emoticon(e, 'angry'); }
  / e:$(":$") { return emoticon(e, 'flushed'); }
  / e:$(":-X" / ":X" / ":-#" / ":#") { return emoticon(e, 'no_mouth'); }
  / e:$(":-O" / ":O") { return emoticon(e, 'open_mouth'); }

EmoticonEquals
  = e:$"=D" { return emoticon(e, 'smiley'); }
  / e:$("=]" / "=)") { return emoticon(e, 'slight_smile'); }
  / e:$"=*" { return emoticon(e, 'kissing_heart'); }
  / e:$"=P" { return emoticon(e, 'stuck_out_tongue'); }
  / e:$"=(" { return emoticon(e, 'disappointed'); }
  / e:$("=/" / "=\\" / "=L") { return emoticon(e, 'confused'); }
  / e:$("=$") { return emoticon(e, 'flushed'); }
  / e:$("=X" / "=#") { return emoticon(e, 'no_mouth'); }

EmoticonGT
  = e:$(">:)" / ">;)" / ">:-)" / ">=)") { return emoticon(e, 'laughing'); }
  / e:$">.<" { return emoticon(e, 'persevere'); }
  / e:$">:P" { return emoticon(e, 'stuck_out_tongue_winking_eye'); }
  / e:$(">:\\" / ">;/") { return emoticon(e, 'confused'); }
  / e:$(">:(" / ">:-(") { return emoticon(e, 'angry'); }
  / e:$(">:[") { return emoticon(e, 'disappointed'); }
  / e:$">:O" { return emoticon(e, 'open_mouth'); }

EmoticonApostrophe
  = e:$("':)" / "':-)" / "'=)" / "':D" / "':-D" / "'=D") { return emoticon(e, 'sweat_smile'); }
  / e:$("':(" / "':-(" / "'=(") { return emoticon(e, 'sweat'); }

EmoticonO
  = e:$("O:-)" / "O:)" / "O;-)" / "O=)" / "O:-3" / "O:3") { return emoticon(e, 'innocent'); }
  / e:$"O_O" { return emoticon(e, 'open_mouth'); }

EmoticonZero
  = e:$("0:-3" / "0:3" / "0:-)" / "0:)" / "0;^)" / "0;-)") { return emoticon(e, 'innocent'); }

EmoticonSemicolon
  = e:$(";)" / ";-)" / ";-]" / ";]" / ";D" / ";^)") { return emoticon(e, 'wink'); }
  / e:$(";(" / ";-(") { return emoticon(e, 'cry'); }

EmoticonAsterisk
  = e:$("*-)" / "*)") { return emoticon(e, 'wink'); }
  / e:$("*\\0\/*" / "*\\O\/*") { return emoticon(e, 'person_gesturing_ok'); }

EmoticonB
  = e:$("B-)" / "B)" / "B-D") { return emoticon(e, 'sunglasses'); }

Emoticon8
  = e:$("8)" / "8-)" / "8-D") { return emoticon(e, 'sunglasses'); }

EmoticonD
  = e:$"D:" { return emoticon(e, 'fearful'); }

EmoticonX
  = e:$"X-P" { return emoticon(e, 'stuck_out_tongue_winking_eye'); }
  / e:$("X)" / "X-)") { return emoticon(e, 'dizzy_face'); }

EmoticonHash
  = e:$("#-)" / "#)") { return emoticon(e, 'dizzy_face'); }

EmoticonPercent
  = e:$("%-)" / "%)") { return emoticon(e, 'dizzy_face'); }

EmoticonParen
  = e:$"(y)" { return emoticon(e, 'thumbsup'); }

EmoticonDash
  = e:$("-___-" / "-__-" / "-_-") { return emoticon(e, 'expressionless'); }

EmoticonBackslash
  = e:$("\\0\\/" / "\\O\\/") { return emoticon(e, 'person_gesturing_ok'); }

/* Unicode emojis */
UnicodeEmoji
  = UnicodeEmojiTagSequence
  / UnicodeEmojiKeycapSequence
  / $(
    (UnicodeEmojiZwjComponent [\u200D])*
    UnicodeEmojiZwjComponent
  )
  / UnicodeEmojiEmoticon
  / UnicodeEmojiTransportAndMapSymbols
  / UnicodeEmojiMiscellaneousTechnical
  / UnicodeEmojiMiscellaneousSymbols
  / UnicodeEmojiDingbats
  / UnicodeEmojiGeometricSquares
  / UnicodeEmojiEnclosedBadges
  / UnicodeEmojiTextPresentation
  / UnicodeEmojiFlags

UnicodeEmojiEmoticon = $([\uD83D] [\uDE00-\uDE4F] [︀-️]?)

UnicodeEmojiSupplementalSymbolsAndPictographs = $([\uD83E] [\uDD00-\uDFFF])

UnicodeEmojiZwjComponent
  = ( UnicodeEmojiSupplementalSymbolsAndPictographs
    / UnicodeEmojiMiscellaneousSymbolsAndPictographs
    / UnicodeEmojiEmoticon
    / UnicodeEmojiTransportAndMapSymbols
    / UnicodeEmojiDingbats
    / UnicodeEmojiMiscellaneousSymbols
    / UnicodeEmojiArrows
    / UnicodeEmojiGeometricSquares
    ) UnicodeEmojiMiscellaneousSymbolsAndPictographsFitzpatrickModifiers?

/* Emoji tag sequence: Black Flag + tag characters (U+E0020-U+E007E) + Cancel Tag (U+E007F), e.g. England/Scotland/Wales flags */
UnicodeEmojiTagSequence = $([\uD83C] [\uDFF4] ([\uDB40] [\uDC20-\uDC7E])+ [\uDB40] [\uDC7F])

UnicodeEmojiKeycapSequence = $([0-9#*] [️]? [⃣])

UnicodeEmojiMiscellaneousSymbolsAndPictographs = $([\uD83C] [\uDF00-\uDFFF] [\uFE00-\uFE0F]?) / $([\uD83D] [\uDC00-\uDDFF] [\uFE00-\uFE0F]?)

UnicodeEmojiMiscellaneousSymbolsAndPictographsFitzpatrickModifiers = $([\uD83C] [\uDFFB-\uDFFF])

UnicodeEmojiTransportAndMapSymbols = $([\uD83D] [\uDE80-\uDEFF] [︀-️]?)

UnicodeEmojiMiscellaneousTechnical = $([\u2300-\u23FF] [\uFE00-\uFE0F]?)

UnicodeEmojiMiscellaneousSymbols = $([\u2600-\u26FF] [\uFE00-\uFE0F]?)

UnicodeEmojiDingbats = $([\u2700-\u27BF] [\uFE00-\uFE0F]?)

/* U+2194/U+2195 only; kept narrow so bare prose arrows (U+2190..U+2193, U+21D2) aren't matched */
UnicodeEmojiArrows = $([\u2194-\u2195] [\uFE00-\uFE0F]?)

UnicodeEmojiGeometricSquares = $([\u2B1B-\u2B1C] [\uFE00-\uFE0F]?) / $([\uD83D] ([\uDFE0-\uDFEB] / [\uDFF0]) [\uFE00-\uFE0F]?)

/* Tight ranges — these enclosed-alphanumeric/ideographic and playing-card blocks are mostly non-emoji */
UnicodeEmojiEnclosedBadges = $([\uD83C] ([\uDCCF] / [\uDD8E] / [\uDD91-\uDD9A] / [\uDE01] / [\uDE32-\uDE3A] / [\uDE50-\uDE51]) [︀-️]?)

/* Default-text chars that are emoji ONLY with a required trailing VS16, so a bare U+00A9/U+2122/U+25B6 in prose stays text */
UnicodeEmojiTextPresentation
  = $([©®‼⁉™ℹ↖-↙↩-↪Ⓜ▪-▫▶◀◻-◾⤴-⤵⬅-⬇⭐⭕〰〽㊗㊙] [️])
  / $([\uD83C] ([\uDC04] / [\uDD70-\uDD71] / [\uDD7E-\uDD7F] / [\uDE02] / [\uDE1A] / [\uDE2F]) [️])

/* Two regional indicators combine into a flag (e.g. U + S = US flag); a single one alone is not an emoji. Narrowed from U+1F100-1F1FF so squared badges aren't mis-grouped as flags. */
UnicodeEmojiFlags = $([\uD83C] [\uDDE6-\uDDFF] [\uD83C] [\uDDE6-\uDDFF])

/**
 *
 * Inline Code
 * e.g: `console.log('hello world')`
 *
 */
InlineCode = "`" text:$([^`\n]+) "`" { return inlineCode(plain(text)); }

/**
 *
 * Colors
 * e.g: color:#ff0000 , color:#ff0
 *
 */
Color = & { return options.colors; } "color:#" rgba:ColorRGBATuple !AnyText {
      return color(...rgba);
    }

ColorRGBATuple = HexByte|3..4| / HexNible|3..4|

/**
 *
 * Macros
 *
 */
Whitespace = w:$Space+ { return plain(w); }

EndOfLine = "\r\n" / "\n" / "\r"

Space = " " / "\t" / "\u00a0"

Escaped = "\\" t:[*_~`#.] { return plain(t); }

Any = t:[^\r\n] { return plain(t); }

AnyText = [\x20-\x27\x2B-\x40\x41-\x5A\x61-\x7A] / NonASCII

Text = text:AnyText { return plain(text); }

Line = t:LineStructure { return plain(t); }

LineStructure = head:$Space* text:$AnyText+ tail:$Space* { return head + text + tail; }

UTF8NamesValidation = $([-_.] / AlphaNumericChar)+

NonASCII = [\x80-\uFFFF]

Unicode = "\\" Digits:$(HexDigit |1..6|) ("\r\n" / [ \t\r\n\f])? { return String.fromCharCode(parseInt(Digits, 16)); }

Digit = [0-9]

Digits = $Digit+

Safe = [$@&+\__#?-]

Extra = [.,!%~*\"':;()=~]

HexDigit = [0-9A-Fa-f]

HexNible = a:HexDigit { return parseInt(a + a, 16); }

HexByte = a:HexDigit b:HexDigit { return parseInt(a + b, 16); }

AlphaDigit = [a-zA-Z0-9]

AlphaNumericOrMarkChar = AlphaOrMarkChar / DecimalNumberChar

AlphaOrMarkChar = AlphaChar / EmojiChar / MarkChar

AlphaNumericChar = AlphaChar / DecimalNumberChar

AlphaChar = [A-Za-z\xAA\xB5\xBA\xC0-\xD6\xD8-\xF6\xF8-\u02C1\u02C6-\u02D1\u02E0-\u02E4\u02EC\u02EE\u0370-\u0374\u0376\u0377\u037A-\u037D\u037F\u0386\u0388-\u038A\u038C\u038E-\u03A1\u03A3-\u03F5\u03F7-\u0481\u048A-\u052F\u0531-\u0556\u0559\u0561-\u0587\u05D0-\u05EA\u05F0-\u05F2\u0620-\u064A\u066E\u066F\u0671-\u06D3\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u06FC\u06FF\u0710\u0712-\u072F\u074D-\u07A5\u07B1\u07CA-\u07EA\u07F4\u07F5\u07FA\u0800-\u0815\u081A\u0824\u0828\u0840-\u0858\u08A0-\u08B4\u08B6-\u08BD\u0904-\u0939\u093D\u0950\u0958-\u0961\u0971-\u0980\u0985-\u098C\u098F\u0990\u0993-\u09A8\u09AA-\u09B0\u09B2\u09B6-\u09B9\u09BD\u09CE\u09DC\u09DD\u09DF-\u09E1\u09F0\u09F1\u0A05-\u0A0A\u0A0F\u0A10\u0A13-\u0A28\u0A2A-\u0A30\u0A32\u0A33\u0A35\u0A36\u0A38\u0A39\u0A59-\u0A5C\u0A5E\u0A72-\u0A74\u0A85-\u0A8D\u0A8F-\u0A91\u0A93-\u0AA8\u0AAA-\u0AB0\u0AB2\u0AB3\u0AB5-\u0AB9\u0ABD\u0AD0\u0AE0\u0AE1\u0AF9\u0B05-\u0B0C\u0B0F\u0B10\u0B13-\u0B28\u0B2A-\u0B30\u0B32\u0B33\u0B35-\u0B39\u0B3D\u0B5C\u0B5D\u0B5F-\u0B61\u0B71\u0B83\u0B85-\u0B8A\u0B8E-\u0B90\u0B92-\u0B95\u0B99\u0B9A\u0B9C\u0B9E\u0B9F\u0BA3\u0BA4\u0BA8-\u0BAA\u0BAE-\u0BB9\u0BD0\u0C05-\u0C0C\u0C0E-\u0C10\u0C12-\u0C28\u0C2A-\u0C39\u0C3D\u0C58-\u0C5A\u0C60\u0C61\u0C80\u0C85-\u0C8C\u0C8E-\u0C90\u0C92-\u0CA8\u0CAA-\u0CB3\u0CB5-\u0CB9\u0CBD\u0CDE\u0CE0\u0CE1\u0CF1\u0CF2\u0D05-\u0D0C\u0D0E-\u0D10\u0D12-\u0D3A\u0D3D\u0D4E\u0D54-\u0D56\u0D5F-\u0D61\u0D7A-\u0D7F\u0D85-\u0D96\u0D9A-\u0DB1\u0DB3-\u0DBB\u0DBD\u0DC0-\u0DC6\u0E01-\u0E30\u0E32\u0E33\u0E40-\u0E46\u0E81\u0E82\u0E84\u0E87\u0E88\u0E8A\u0E8D\u0E94-\u0E97\u0E99-\u0E9F\u0EA1-\u0EA3\u0EA5\u0EA7\u0EAA\u0EAB\u0EAD-\u0EB0\u0EB2\u0EB3\u0EBD\u0EC0-\u0EC4\u0EC6\u0EDC-\u0EDF\u0F00\u0F40-\u0F47\u0F49-\u0F6C\u0F88-\u0F8C\u1000-\u102A\u103F\u1050-\u1055\u105A-\u105D\u1061\u1065\u1066\u106E-\u1070\u1075-\u1081\u108E\u10A0-\u10C5\u10C7\u10CD\u10D0-\u10FA\u10FC-\u1248\u124A-\u124D\u1250-\u1256\u1258\u125A-\u125D\u1260-\u1288\u128A-\u128D\u1290-\u12B0\u12B2-\u12B5\u12B8-\u12BE\u12C0\u12C2-\u12C5\u12C8-\u12D6\u12D8-\u1310\u1312-\u1315\u1318-\u135A\u1380-\u138F\u13A0-\u13F5\u13F8-\u13FD\u1401-\u166C\u166F-\u167F\u1681-\u169A\u16A0-\u16EA\u16F1-\u16F8\u1700-\u170C\u170E-\u1711\u1720-\u1731\u1740-\u1751\u1760-\u176C\u176E-\u1770\u1780-\u17B3\u17D7\u17DC\u1820-\u1877\u1880-\u1884\u1887-\u18A8\u18AA\u18B0-\u18F5\u1900-\u191E\u1950-\u196D\u1970-\u1974\u1980-\u19AB\u19B0-\u19C9\u1A00-\u1A16\u1A20-\u1A54\u1AA7\u1B05-\u1B33\u1B45-\u1B4B\u1B83-\u1BA0\u1BAE\u1BAF\u1BBA-\u1BE5\u1C00-\u1C23\u1C4D-\u1C4F\u1C5A-\u1C7D\u1C80-\u1C88\u1CE9-\u1CEC\u1CEE-\u1CF1\u1CF5\u1CF6\u1D00-\u1DBF\u1E00-\u1F15\u1F18-\u1F1D\u1F20-\u1F45\u1F48-\u1F4D\u1F50-\u1F57\u1F59\u1F5B\u1F5D\u1F5F-\u1F7D\u1F80-\u1FB4\u1FB6-\u1FBC\u1FBE\u1FC2-\u1FC4\u1FC6-\u1FCC\u1FD0-\u1FD3\u1FD6-\u1FDB\u1FE0-\u1FEC\u1FF2-\u1FF4\u1FF6-\u1FFC\u2071\u207F\u2090-\u209C\u2102\u2107\u210A-\u2113\u2115\u2119-\u211D\u2124\u2126\u2128\u212A-\u212D\u212F-\u2139\u213C-\u213F\u2145-\u2149\u214E\u2183\u2184\u2C00-\u2C2E\u2C30-\u2C5E\u2C60-\u2CE4\u2CEB-\u2CEE\u2CF2\u2CF3\u2D00-\u2D25\u2D27\u2D2D\u2D30-\u2D67\u2D6F\u2D80-\u2D96\u2DA0-\u2DA6\u2DA8-\u2DAE\u2DB0-\u2DB6\u2DB8-\u2DBE\u2DC0-\u2DC6\u2DC8-\u2DCE\u2DD0-\u2DD6\u2DD8-\u2DDE\u2E2F\u3005\u3006\u3031-\u3035\u303B\u303C\u3041-\u3096\u309D-\u309F\u30A1-\u30FA\u30FC-\u30FF\u3105-\u312D\u3131-\u318E\u31A0-\u31BA\u31F0-\u31FF\u3400-\u4DB5\u4E00-\u9FD5\uA000-\uA48C\uA4D0-\uA4FD\uA500-\uA60C\uA610-\uA61F\uA62A\uA62B\uA640-\uA66E\uA67F-\uA69D\uA6A0-\uA6E5\uA717-\uA71F\uA722-\uA788\uA78B-\uA7AE\uA7B0-\uA7B7\uA7F7-\uA801\uA803-\uA805\uA807-\uA80A\uA80C-\uA822\uA840-\uA873\uA882-\uA8B3\uA8F2-\uA8F7\uA8FB\uA8FD\uA90A-\uA925\uA930-\uA946\uA960-\uA97C\uA984-\uA9B2\uA9CF\uA9E0-\uA9E4\uA9E6-\uA9EF\uA9FA-\uA9FE\uAA00-\uAA28\uAA40-\uAA42\uAA44-\uAA4B\uAA60-\uAA76\uAA7A\uAA7E-\uAAAF\uAAB1\uAAB5\uAAB6\uAAB9-\uAABD\uAAC0\uAAC2\uAADB-\uAADD\uAAE0-\uAAEA\uAAF2-\uAAF4\uAB01-\uAB06\uAB09-\uAB0E\uAB11-\uAB16\uAB20-\uAB26\uAB28-\uAB2E\uAB30-\uAB5A\uAB5C-\uAB65\uAB70-\uABE2\uAC00-\uD7A3\uD7B0-\uD7C6\uD7CB-\uD7FB\uF900-\uFA6D\uFA70-\uFAD9\uFB00-\uFB06\uFB13-\uFB17\uFB1D\uFB1F-\uFB28\uFB2A-\uFB36\uFB38-\uFB3C\uFB3E\uFB40\uFB41\uFB43\uFB44\uFB46-\uFBB1\uFBD3-\uFD3D\uFD50-\uFD8F\uFD92-\uFDC7\uFDF0-\uFDFB\uFE70-\uFE74\uFE76-\uFEFC\uFF21-\uFF3A\uFF41-\uFF5A\uFF66-\uFFBE\uFFC2-\uFFC7\uFFCA-\uFFCF\uFFD2-\uFFD7\uFFDA-\uFFDC]

DecimalNumberChar = [0-9\u0660-\u0669\u06F0-\u06F9\u07C0-\u07C9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0DE6-\u0DEF\u0E50-\u0E59\u0ED0-\u0ED9\u0F20-\u0F29\u1040-\u1049\u1090-\u1099\u17E0-\u17E9\u1810-\u1819\u1946-\u194F\u19D0-\u19D9\u1A80-\u1A89\u1A90-\u1A99\u1B50-\u1B59\u1BB0-\u1BB9\u1C40-\u1C49\u1C50-\u1C59\uA620-\uA629\uA8D0-\uA8D9\uA900-\uA909\uA9D0-\uA9D9\uA9F0-\uA9F9\uAA50-\uAA59\uABF0-\uABF9\uFF10-\uFF19]

EmojiChar = [\u2700-\u27bf\udde6-\uddff\ud800-\udbff\udc00-\udfff\ufe0e\ufe0f\u0300-\u036f\ufe20-\ufe23\u20d0-\u20f0\ud83c\udffb-\udfff\u200d\u3299\u3297\u303d\u3030\u24c2\ud83c\udd70-\udd71\udd7e-\udd7f\udd8e\udd91-\udd9a\udde6-\uddff\ude01-\ude02\ude1a\ude2f\ude32-\ude3a\ude50-\ude51\u203c\u2049\u25aa-\u25ab\u25b6\u25c0\u25fb-\u25fe\u00a9\u00ae\u2122\u2139\udc04\u2600-\u26FF\u2b05\u2b06\u2b07\u2b1b\u2b1c\u2b50\u2b55\u231a\u231b\u2328\u23cf\u23e9-\u23f3\u23f8-\u23fa\udccf\u2935\u2934\u2190-\u21ff]

MarkChar = [\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0711\u0730-\u074A\u07A6-\u07B0\u07EB-\u07F3\u0816-\u0819\u081B-\u0823\u0825-\u0827\u0829-\u082D\u0859-\u085B\u08D4-\u08E1\u08E3-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963\u0981-\u0983\u09BC\u09BE-\u09C4\u09C7\u09C8\u09CB-\u09CD\u09D7\u09E2\u09E3\u0A01-\u0A03\u0A3C\u0A3E-\u0A42\u0A47\u0A48\u0A4B-\u0A4D\u0A51\u0A70\u0A71\u0A75\u0A81-\u0A83\u0ABC\u0ABE-\u0AC5\u0AC7-\u0AC9\u0ACB-\u0ACD\u0AE2\u0AE3\u0B01-\u0B03\u0B3C\u0B3E-\u0B44\u0B47\u0B48\u0B4B-\u0B4D\u0B56\u0B57\u0B62\u0B63\u0B82\u0BBE-\u0BC2\u0BC6-\u0BC8\u0BCA-\u0BCD\u0BD7\u0C00-\u0C03\u0C3E-\u0C44\u0C46-\u0C48\u0C4A-\u0C4D\u0C55\u0C56\u0C62\u0C63\u0C81-\u0C83\u0CBC\u0CBE-\u0CC4\u0CC6-\u0CC8\u0CCA-\u0CCD\u0CD5\u0CD6\u0CE2\u0CE3\u0D01-\u0D03\u0D3E-\u0D44\u0D46-\u0D48\u0D4A-\u0D4D\u0D57\u0D62\u0D63\u0D82\u0D83\u0DCA\u0DCF-\u0DD4\u0DD6\u0DD8-\u0DDF\u0DF2\u0DF3\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EB9\u0EBB\u0EBC\u0EC8-\u0ECD\u0F18\u0F19\u0F35\u0F37\u0F39\u0F3E\u0F3F\u0F71-\u0F84\u0F86\u0F87\u0F8D-\u0F97\u0F99-\u0FBC\u0FC6\u102B-\u103E\u1056-\u1059\u105E-\u1060\u1062-\u1064\u1067-\u106D\u1071-\u1074\u1082-\u108D\u108F\u109A-\u109D\u135D-\u135F\u1712-\u1714\u1732-\u1734\u1752\u1753\u1772\u1773\u17B4-\u17D3\u17DD\u180B-\u180D\u1885\u1886\u18A9\u1920-\u192B\u1930-\u193B\u1A17-\u1A1B\u1A55-\u1A5E\u1A60-\u1A7C\u1A7F\u1AB0-\u1ABE\u1B00-\u1B04\u1B34-\u1B44\u1B6B-\u1B73\u1B80-\u1B82\u1BA1-\u1BAD\u1BE6-\u1BF3\u1C24-\u1C37\u1CD0-\u1CD2\u1CD4-\u1CE8\u1CED\u1CF2-\u1CF4\u1CF8\u1CF9\u1DC0-\u1DF5\u1DFB-\u1DFF\u20D0-\u20F0\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\u302A-\u302F\u3099\u309A\uA66F-\uA672\uA674-\uA67D\uA69E\uA69F\uA6F0\uA6F1\uA802\uA806\uA80B\uA823-\uA827\uA880\uA881\uA8B4-\uA8C5\uA8E0-\uA8F1\uA926-\uA92D\uA947-\uA953\uA980-\uA983\uA9B3-\uA9C0\uA9E5\uAA29-\uAA36\uAA43\uAA4C\uAA4D\uAA7B-\uAA7D\uAAB0\uAAB2-\uAAB4\uAAB7\uAAB8\uAABE\uAABF\uAAC1\uAAEB-\uAAEF\uAAF5\uAAF6\uABE3-\uABEA\uABEC\uABED\uFB1E\uFE00-\uFE0F\uFE20-\uFE2F]
