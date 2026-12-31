mod parser;

use napi::bindgen_prelude::{AsyncTask, Buffer};
use napi::{Env, Task};
use napi_derive::napi;
use parser::{Parser, ParserConfig};

#[napi(object)]
pub struct KatexOptions {
    pub dollar_syntax: Option<bool>,
    pub parenthesis_syntax: Option<bool>,
}

#[napi(object)]
pub struct ParserOptions {
    pub colors: Option<bool>,
    pub emoticons: Option<bool>,
    pub katex: Option<KatexOptions>,
    pub custom_domains: Option<Vec<String>>,
}

impl From<Option<ParserOptions>> for ParserConfig {
    fn from(opts: Option<ParserOptions>) -> Self {
        let mut config = ParserConfig::default();
        if let Some(opts) = opts {
            if let Some(colors) = opts.colors {
                config.colors = colors;
            }
            if let Some(emoticons) = opts.emoticons {
                config.emoticons = emoticons;
            }
            if let Some(katex) = opts.katex {
                if let Some(dollar) = katex.dollar_syntax {
                    config.katex_dollar = dollar;
                }
                if let Some(paren) = katex.parenthesis_syntax {
                    config.katex_parenthesis = paren;
                }
            }
            if let Some(domains) = opts.custom_domains {
                config.custom_domains = domains;
            }
        }
        config
    }
}

#[napi]
pub fn parse(input: String, options: Option<ParserOptions>) -> napi::Result<serde_json::Value> {
    let config = ParserConfig::from(options);
    let result = Parser::parse(&input, config);
    serde_json::to_value(&result).map_err(|e| napi::Error::from_reason(e.to_string()))
}

#[napi(js_name = "parseJson")]
pub fn parse_json(input: String, options: Option<ParserOptions>) -> napi::Result<String> {
    let config = ParserConfig::from(options);
    let result = Parser::parse(&input, config);
    serde_json::to_string(&result).map_err(|e| napi::Error::from_reason(e.to_string()))
}

#[napi(js_name = "parseFlat")]
pub fn parse_flat(input: String, options: Option<ParserOptions>) -> napi::Result<Buffer> {
    let config = ParserConfig::from(options);
    let bytes = Parser::parse_flat(&input, config);
    Ok(bytes.into())
}

pub struct ParseFlatTask {
    input: String,
    config: ParserConfig,
}

impl Task for ParseFlatTask {
    type Output = Vec<u8>;
    type JsValue = Buffer;

    fn compute(&mut self) -> napi::Result<Self::Output> {
        Ok(Parser::parse_flat(&self.input, self.config.clone()))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> napi::Result<Self::JsValue> {
        Ok(output.into())
    }
}

#[napi(js_name = "parseFlatAsync")]
pub fn parse_flat_async(input: String, options: Option<ParserOptions>) -> AsyncTask<ParseFlatTask> {
    AsyncTask::new(ParseFlatTask {
        input,
        config: ParserConfig::from(options),
    })
}

