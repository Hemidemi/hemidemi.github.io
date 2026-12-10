# frozen_string_literal: true
# Run from the repository root: ruby _checks/publication.rb BASE [CANDIDATE]
require 'yaml'
require 'time'
require 'date'
require 'open3'
require 'find'
AXES = ['자본의 흐름', '산업과 기술의 변화', '정책과 제도', '사람들의 소비 변화'].freeze
KINDS = %w[일간 주간 월간 연간].freeze
START = '<!-- arche:body -->'
FINISH = '<!-- arche:end -->'
ZONED_SECONDS = /\A(\d{4})-(\d{2})-(\d{2})T
                 (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d
                 (?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)\z/x
def git(*args)
  result, status = Open3.capture2('git', *args)
  abort 'Git history is unavailable. Fetch the deployment branch first.' unless status.success?
  result
end
def resolve(ref)
  abort 'Invalid revision.' unless ref.match?(/\A[\w.\/^-]+\z/) && !ref.start_with?('-')
  git('rev-parse', '--verify', "#{ref}^{commit}").strip
end
def article_path!(path, regular)
  abort "#{path}: Not a regular Markdown article (.md or .markdown)." unless regular && %w[.md .markdown].include?(File.extname(path))
  path
end
def article_paths(ref)
  if ref
    git('ls-tree', '-rtz', ref, '--', 'articles').split("\0").map do |entry|
      header, path = entry.split("\t", 2)
      mode, type = header.split
      next if mode == '040000' && type == 'tree'
      article_path!(path, type == 'blob' && %w[100644 100755].include?(mode))
    end.compact
  else
    return [] unless File.symlink?('articles') || File.exist?('articles')
    Find.find('articles', ignore_error: false).map do |path|
      stat = File.lstat(path)
      next if stat.directory?
      article_path!(path, stat.file?)
    end.compact
  end
end
def articles(ref)
  article_paths(ref).map do |path|
    text = ref ? git('show', "#{ref}:#{path}") : File.read(path, encoding: 'UTF-8')
    fm = text.match(/\A---\s*\n(.*?)\n---\s*\n(.*)\z/m)
    abort "Missing front matter: #{path}" unless fm
    data = YAML.safe_load(fm[1]); abort "Invalid front matter: #{path}" unless data.is_a?(Hash)
    [path, data, fm[2]]
  end
end
def expect(value, file, rule)
  abort "#{file}: #{rule}" unless value
end
def instant(value)
  fields = value.is_a?(String) && ZONED_SECONDS.match(value)
  return nil unless fields && Date.valid_date?(*fields.captures.map(&:to_i), Date::GREGORIAN)
  Time.iso8601(value)
rescue ArgumentError
  nil
end
def check_snapshot(ref, parents, now)
  current = articles(ref); by_id = {}; by_url = {}
  current.each do |path, m, body|
    expect(m.values_at('type','visibility','status') == %w[analysis public published] && m.fetch('published', true) == true, path, 'Only ready, public analyses belong here.')
    id, url, at = m.values_at('id', 'permalink', 'published_at')
    expect(id.is_a?(String) && id.match?(/\A[a-z0-9-]+\z/) && !by_id.key?(id), path, 'Missing, invalid or duplicate ID.')
    expect(url.is_a?(String) && url.match?(%r{\A/articles/[a-z0-9-]+/\z}) && !by_url.key?(url), path, 'Invalid or duplicate permalink.')
    by_id[id] = by_url[url] = m
    first = instant(at); expect(first && first <= now, path, 'Missing, invalid or future first publication.')
    expect(%w[title summary].all?{|f| m[f].is_a?(String) && !m[f].strip.empty?}, path, 'A title and public summary are required.')
    expect(AXES.include?(m['axis']) && (m['kind'].nil? || KINDS.include?(m['kind'])), path, 'Unknown topic or article format.')
    expect(m['source_orgs'].is_a?(Array) && !m['source_orgs'].empty? && m['source_orgs'].all?{|s| s.is_a?(String) && !s.strip.empty?}, path, 'Source organization names are required.')
    expect(body.scan(START).size == 1 && body.scan(FINISH).size == 1 && body.index(START) < body.index(FINISH) && !body.split(START,2).last.split(FINISH,2).first.strip.empty?, path, 'Mark the current searchable body once, before sources and change history.')
    if m['updated_at']
      last = instant(m['updated_at']); expect(last && last >= first && last <= now, path, 'Invalid last update.')
    end
  end
  # Only identities are inherited: deployment history may predate the required metadata.
  parents.each do |parent|
    articles(parent).each do |path, prev, _|
      next unless prev['permalink']
      cur = by_url[prev['permalink']]; expect(cur, path, 'Do not remove or change an already-published URL.')
      %w[id published_at].each do |f|
        expect(cur[f] == prev[f], path, "Do not change published #{f}.") if prev[f]
      end
    end
  end
  current.size
end
base = resolve(ARGV[0] || 'origin/main')
target = ARGV[1] && resolve(ARGV[1]); now = Time.now
if target
  abort 'BASE must be a verifiable ancestor of CANDIDATE.' unless system('git', 'merge-base', '--is-ancestor', base, target)
  commits = git('rev-list', '--topo-order', '--reverse', '--parents', "#{base}..#{target}").lines
  commits.each do |line|
    ref, *parents = line.split
    check_snapshot(ref, parents, now)
  end
  checked = "#{commits.size} proposed commits"
else
  checked = "#{check_snapshot(nil, [base], now)} articles"
end
puts "Publication check passed: #{checked}; original URLs and first dates preserved."
