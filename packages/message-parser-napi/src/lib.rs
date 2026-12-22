mod parser;

use napi::bindgen_prelude::{AsyncTask, Buffer};
use napi::{Env, Task};
use napi_derive::napi;
use parser::{Parser, ParserConfig};

#[napi]
pub fn parse(input: String) -> napi::Result<serde_json::Value> {
    let config = ParserConfig::default();
    let result = Parser::parse(&input, config);
    serde_json::to_value(&result).map_err(|e| napi::Error::from_reason(e.to_string()))
}

#[napi(js_name = "parseJson")]
pub fn parse_json(input: String) -> napi::Result<String> {
    let config = ParserConfig::default();
    let result = Parser::parse(&input, config);
    serde_json::to_string(&result).map_err(|e| napi::Error::from_reason(e.to_string()))
}

#[napi(js_name = "parseFlat")]
pub fn parse_flat(input: String) -> napi::Result<Buffer> {
    let config = ParserConfig::default();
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
pub fn parse_flat_async(input: String) -> AsyncTask<ParseFlatTask> {
    AsyncTask::new(ParseFlatTask {
        input,
        config: ParserConfig::default(),
    })
}

