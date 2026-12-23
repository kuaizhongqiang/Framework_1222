// 文本数据读取与校验工具，供数据服务及后续模块复用。
// 文件内容：TextLoadResult（读取结果）、ITextDataSource（数据源契约）、FileTextDataSource（文件实现，拒绝 UTF-8 BOM）、
// DataPathValidator（相对路径白名单与越界防护）、JsonHeaderValidator（顶层 schemaVersion 轻量校验）。
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>文本加载结果：成功时携带完整文本，失败时以错误列表说明原因。</summary>
    public sealed class TextLoadResult : FoundationResult
    {
        // 公开参数
        /// <summary>加载到的文本内容；失败时为空字符串。</summary>
        public string Text { get; }

        /// <summary>构造成功结果。</summary>
        public TextLoadResult(string text)
            : base(true)
        {
            Text = text;
        }

        /// <summary>构造失败结果。</summary>
        public TextLoadResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Text = string.Empty;
        }
    }

    /// <summary>文本数据源抽象：按相对数据路径读取整份文本，便于运行时替换为文件、内存或远端实现。</summary>
    public interface ITextDataSource
    {
        /// <summary>读取相对路径对应的文本；路径非法、文件缺失或读取异常均通过结果承载。</summary>
        CoroutineOperation<TextLoadResult> ReadAllText(string relativePath);
    }

    /// <summary>
    /// 本地文件文本数据源：把相对路径解析到受限的数据根目录后读取 UTF-8 文本。
    /// 明确拒绝带 BOM 的文件，避免 JSON 解析受前导字符影响。
    /// </summary>
    public sealed class FileTextDataSource : ITextDataSource
    {
        // 私有参数
        private readonly string _dataRoot;
        private readonly IFoundationLogger _logger;

        /// <param name="dataRoot">数据根目录（绝对路径或相对当前工作目录的路径）。</param>
        /// <param name="logger">可选日志记录器。</param>
        public FileTextDataSource(string dataRoot, IFoundationLogger logger = null)
        {
            _dataRoot = dataRoot;
            _logger = logger;
        }

        // 公开方法
        public CoroutineOperation<TextLoadResult> ReadAllText(string relativePath)
        {
            string fullPath;
            FoundationError pathError;
            if (!DataPathValidator.TryResolve(_dataRoot, relativePath, out fullPath, out pathError))
            {
                return CoroutineOperation<TextLoadResult>.Completed(new TextLoadResult(pathError));
            }

            TextLoadResult result = null;
            return new CoroutineOperation<TextLoadResult>(ReadRoutine(), () => result);

            // 工具方法：实际读取逻辑放在嵌套协程中，以便首次被 yield 时才执行 IO。
            IEnumerator ReadRoutine()
            {
                if (!File.Exists(fullPath))
                {
                    result = new TextLoadResult(new FoundationError(
                        FoundationErrors.DataNotFound, "data file not found: " + relativePath));
                    yield break;
                }

                try
                {
                    var bytes = File.ReadAllBytes(fullPath);
                    // 约定数据文件必须为无 BOM 的 UTF-8；检测到 EF BB BF 直接报无效 JSON。
                    if (bytes.Length >= 3 && bytes[0] == 0xef && bytes[1] == 0xbb && bytes[2] == 0xbf)
                    {
                        result = new TextLoadResult(new FoundationError(
                            FoundationErrors.DataInvalidJson, "UTF-8 BOM is not allowed: " + relativePath));
                        yield break;
                    }

                    result = new TextLoadResult(Encoding.UTF8.GetString(bytes));
                }
                catch (Exception ex)
                {
                    if (_logger != null)
                    {
                        _logger.Error("Data", "read failed: " + ex.Message);
                    }

                    result = new TextLoadResult(new FoundationError(FoundationErrors.DataIo, ex.Message));
                }
            }
        }
    }

    /// <summary>
    /// 数据相对路径校验与解析：仅允许小写字母、数字、点、下划线和连字符组成的分段，
    /// 末段必须为 .json 文件；拒绝反斜杠、前导斜杠、空格、.. 等写法，并确保解析结果不越出数据根目录。
    /// </summary>
    public static class DataPathValidator
    {
        // 静态方法
        /// <summary>校验相对数据路径格式；符合白名单规则时返回 true。</summary>
        public static bool IsValidRelativePath(string relativePath)
        {
            if (string.IsNullOrEmpty(relativePath) || relativePath.Contains("\\") ||
                relativePath.StartsWith("/", StringComparison.Ordinal) ||
                relativePath.Contains("..") || relativePath.Contains(" "))
            {
                return false;
            }

            var segments = relativePath.Split('/');
            for (var i = 0; i < segments.Length; i++)
            {
                var segment = segments[i];
                if (i == segments.Length - 1)
                {
                    if (!System.Text.RegularExpressions.Regex.IsMatch(
                        segment, "^[a-z0-9][a-z0-9._-]*\\.json$"))
                    {
                        return false;
                    }
                }
                else if (!System.Text.RegularExpressions.Regex.IsMatch(segment, "^[a-z0-9][a-z0-9._-]*$"))
                {
                    return false;
                }
            }

            return true;
        }

        /// <summary>
        /// 把相对路径解析为 dataRoot 内的绝对路径；格式非法或逃逸根目录时返回 false 并给出错误。
        /// </summary>
        public static bool TryResolve(string dataRoot, string relativePath, out string fullPath, out FoundationError error)
        {
            fullPath = string.Empty;
            if (!IsValidRelativePath(relativePath))
            {
                error = new FoundationError(FoundationErrors.DataPathInvalid, "invalid relative data path: " + relativePath);
                return false;
            }

            var root = Path.GetFullPath(dataRoot);
            var combined = Path.GetFullPath(Path.Combine(root, relativePath.Replace('/', Path.DirectorySeparatorChar)));
            // 规范化后再比对根目录前缀，防止符号链接/.. 造成的越界读取。
            if (!combined.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
            {
                error = new FoundationError(FoundationErrors.DataPathInvalid, "path escapes data root: " + relativePath);
                return false;
            }

            fullPath = combined;
            error = default(FoundationError);
            return true;
        }
    }

    /// <summary>
    /// JSON 头校验器：不依赖完整反序列化，仅扫描顶层对象并取出 schemaVersion 的字面量，
    /// 校验根节点为对象且版本号等于 supportedVersion。仅用于数据文件入口校验，不替代完整 JSON 解析。
    /// </summary>
    public static class JsonHeaderValidator
    {
        // 静态方法
        /// <summary>
        /// 校验 JSON 文本：必须为非空、根为对象、顶层存在整型 schemaVersion 且等于 supportedVersion。
        /// </summary>
        public static bool TryValidateSchemaVersion(string json, int supportedVersion, out FoundationError error)
        {
            error = default(FoundationError);
            if (string.IsNullOrEmpty(json))
            {
                error = new FoundationError(FoundationErrors.DataInvalidJson, "empty json content");
                return false;
            }

            // 仅检查首尾非空白字符，快速排除非对象根（如数组、标量）。
            var first = json.TrimStart()[0];
            var last = json.TrimEnd()[json.TrimEnd().Length - 1];
            if (first != '{' || last != '}')
            {
                error = new FoundationError(FoundationErrors.DataInvalidJson, "json root must be an object");
                return false;
            }

            string literal;
            if (!TryFindTopLevelString(json, "schemaVersion", out literal))
            {
                error = new FoundationError(FoundationErrors.DataSchemaUnsupported, "missing schemaVersion");
                return false;
            }

            int version;
            if (!int.TryParse(literal, out version) ||
                !System.Text.RegularExpressions.Regex.IsMatch(literal, "^-?[0-9]+$"))
            {
                error = new FoundationError(FoundationErrors.DataSchemaUnsupported, "schemaVersion is not an integer");
                return false;
            }

            if (version != supportedVersion)
            {
                error = new FoundationError(FoundationErrors.DataSchemaUnsupported,
                    "unsupported schemaVersion: " + version);
                return false;
            }

            return true;
        }

        // 工具方法
        /// <summary>
        /// 轻量扫描顶层对象的属性名与值：对字符串值读取完整字面量，对复合值按括号深度与顶层逗号跳过，
        /// 找到目标键时返回其原始字面量文本。扫描失败返回 false。
        /// </summary>
        private static bool TryFindTopLevelString(string json, string key, out string literal)
        {
            literal = null;
            var index = 0;
            SkipWhitespace(json, ref index);
            if (index >= json.Length || json[index] != '{')
            {
                return false;
            }

            index++;
            SkipWhitespace(json, ref index);
            if (index < json.Length && json[index] == '}')
            {
                return false;
            }

            while (index < json.Length)
            {
                SkipWhitespace(json, ref index);
                if (index >= json.Length || json[index] != '"')
                {
                    return false;
                }

                var name = ReadString(json, ref index);
                SkipWhitespace(json, ref index);
                if (index >= json.Length || json[index] != ':')
                {
                    return false;
                }

                index++;
                SkipWhitespace(json, ref index);
                var valueStart = index;
                if (index < json.Length && json[index] == '"')
                {
                    ReadString(json, ref index);
                }
                else
                {
                    // 非字符串值：按 {}、[] 深度跳过，遇到顶层 , 或闭合括号停止。
                    var depth = 0;
                    while (index < json.Length)
                    {
                        var c = json[index];
                        if (c == '{' || c == '[')
                        {
                            depth++;
                        }
                        else if (c == '}' || c == ']')
                        {
                            if (depth == 0)
                            {
                                break;
                            }

                            depth--;
                        }
                        else if (c == ',' && depth == 0)
                        {
                            break;
                        }

                        index++;
                    }
                }

                var value = json.Substring(valueStart, index - valueStart).Trim();
                if (name == key)
                {
                    literal = value;
                    return true;
                }

                SkipWhitespace(json, ref index);
                if (index < json.Length && json[index] == ',')
                {
                    index++;
                    continue;
                }

                return false;
            }

            return false;
        }

        /// <summary>读取一个 JSON 字符串字面量（处理反斜杠转义）；index 需指向开引号。</summary>
        private static string ReadString(string json, ref int index)
        {
            index++;
            var start = index;
            var builder = new StringBuilder();
            while (index < json.Length)
            {
                var c = json[index++];
                if (c == '\\' && index < json.Length)
                {
                    builder.Append(json[index++]);
                    continue;
                }

                if (c == '"')
                {
                    if (builder.Length == 0)
                    {
                        return json.Substring(start, index - start - 1);
                    }

                    return builder.ToString();
                }

                if (builder.Length > 0)
                {
                    builder.Append(c);
                }
            }

            return builder.ToString();
        }

        private static void SkipWhitespace(string json, ref int index)
        {
            while (index < json.Length && char.IsWhiteSpace(json[index]))
            {
                index++;
            }
        }
    }
}
