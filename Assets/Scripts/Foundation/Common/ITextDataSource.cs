using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class TextLoadResult : FoundationResult
    {
        // 公开参数
        public string Text { get; }

        public TextLoadResult(string text)
            : base(true)
        {
            Text = text;
        }

        public TextLoadResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Text = string.Empty;
        }
    }

    public interface ITextDataSource
    {
        CoroutineOperation<TextLoadResult> ReadAllText(string relativePath);
    }

    public sealed class FileTextDataSource : ITextDataSource
    {
        // 私有参数
        private readonly string _dataRoot;
        private readonly IFoundationLogger _logger;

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

            // 工具方法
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

    public static class DataPathValidator
    {
        // 静态方法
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

    public static class JsonHeaderValidator
    {
        // 静态方法
        public static bool TryValidateSchemaVersion(string json, int supportedVersion, out FoundationError error)
        {
            error = default(FoundationError);
            if (string.IsNullOrEmpty(json))
            {
                error = new FoundationError(FoundationErrors.DataInvalidJson, "empty json content");
                return false;
            }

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
